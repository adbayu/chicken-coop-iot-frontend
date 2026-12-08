/*
  Smart Poultry System - firmware ESP32-C3 SuperMini
  Menggabungkan: relay lampu + pompa, DFPlayer Mini, SHT30, WiFi + hotspot setup,
  sinkronisasi ke server (POST /api/v1/device/telemetry), dan API lokal untuk perawatan.
  Dokumentasi lengkap: docs/iot-backend.md

  Arduino IDE:
    Board  : ESP32C3 Dev Module
    Tools  : USB CDC On Boot -> Enabled, Partition Scheme -> Huge APP
    Library: tidak perlu tambahan (semua bawaan core ESP32)
  Sebelum compile: salin secrets.example.h menjadi secrets.h lalu isi.

  Pin:
    GPIO0  relay IN1 (lampu 220V)     GPIO1  relay IN2 (pompa 220V)
    GPIO6  SHT30 SDA                  GPIO7  SHT30 SCL
    GPIO20 RX <- TX DFPlayer          GPIO21 TX -> RX DFPlayer (lewat 1k)
*/

#include <WiFi.h>
#include <WebServer.h>
#include <DNSServer.h>
#include <ESPmDNS.h>
#include <Preferences.h>
#include <Wire.h>
#include <HTTPClient.h>
#include <WiFiClient.h>
#include <WiFiClientSecure.h>
#include <time.h>
#include <esp_task_wdt.h>
#include "secrets.h"

#define FW_VERSION "1.1.6"
#define HOSTNAME   "smartpoultry"   // http://smartpoultry.local

// ---------- pin ----------
const int PIN_LAMP = 0;
const int PIN_PUMP = 1;
const int PIN_SDA  = 6;
const int PIN_SCL  = 7;
const int DF_RX    = 20;
const int DF_TX    = 21;

const bool RELAY_ON  = LOW;    // modul relay aktif LOW
const bool RELAY_OFF = HIGH;

// ---------- batas & waktu ----------
const uint32_t WIFI_CONNECT_TIMEOUT_MS = 30000;   // gagal sambung saat boot -> hotspot
const uint32_t WIFI_LOST_TIMEOUT_MS    = 120000;  // putus saat jalan -> hotspot
const uint32_t WIFI_RETRY_MS           = 15000;   // putus: sambung ulang sendiri (scan + begin) tiap 15 dtk
const uint32_t SENSOR_INTERVAL_MS      = 2000;
const uint32_t SYNC_INTERVAL_MS        = 10000;   // kirim telemetri & ambil perintah
const uint16_t HTTP_TIMEOUT_MS         = 8000;    // jaringan seluler (hotspot/modem) kadang lambat; 4 dtk sering -11
const uint8_t  TLS_HANDSHAKE_S         = 8;       // bawaan core 120 dtk: sinyal lemah membuat loop macet 2 menit
const uint8_t  SYNC_FAILS_RECONNECT    = 6;       // 6x gagal sambung ke server (~1 menit) -> sambung ulang WiFi
// Lonjakan listrik saat relay pompa berpindah bisa membuat ESP macet (bukan restart) sehingga offline
// berjam-jam dan relay pompa tertahan. Watchdog me-restart bila loop berhenti > 60 dtk, dan bila server
// tak terjangkau 10 menit (tumpukan WiFi macet) perangkat restart sendiri.
const uint32_t LOOP_WDT_MS             = 60000;   // > blok terlama yang wajar (sambung + TLS + baca ~25 dtk)
const uint32_t NO_SYNC_RESTART_MS      = 600000;
// WiFi tersambung tapi internet/server mati 3 menit -> hotspot setup juga dinyalakan, supaya bisa ganti WiFi dari HP.
const uint32_t NO_SERVER_PORTAL_MS     = 180000;
const uint32_t LOG_UPLOAD_MS           = 600000;  // kirim baris log baru ke server tiap 10 menit
const uint16_t PUMP_DEFAULT_S          = 60;
const uint16_t PUMP_MAX_S              = 600;     // pompa tidak boleh lebih dari 10 menit sekali jalan
const uint8_t  TRACK_COUNT             = 4;       // /mp3/0001.mp3 .. 0004.mp3
// ESP32-C3 SuperMini: antena kecil, daya TX penuh membuat auth WiFi gagal (AUTH_EXPIRE)
const wifi_power_t WIFI_TX_POWER       = WIFI_POWER_8_5dBm;
const long     TZ_OFFSET_S             = 7 * 3600; // WIB

struct WifiCred { String ssid, pass; };

WebServer server(80);
DNSServer dns;
Preferences prefs;

// ---------- state ----------
struct Schedule { bool enabled; uint16_t onMin; uint16_t offMin; int8_t lastWanted; };

struct {
  bool sensorOk = false;
  float temperatureC = NAN;
  float humidityPercent = NAN;

  bool lampOn = false;
  bool pumpOn = false;
  uint32_t pumpUntil = 0;
  uint16_t pumpMaxS = PUMP_DEFAULT_S;

  bool musicOn = false;
  uint8_t track = 1;
  uint8_t volume = 100;          // 0..100 (web), dipetakan ke 0..30 DFPlayer
  bool dfReady = false;
  int dfFiles = -1;
  uint32_t lastFinish = 0;

  Schedule lampSch  = {false, 17 * 60, 22 * 60, -1};
  Schedule musicSch = {false,  6 * 60,  9 * 60, -1};

  bool portal = false;
  uint32_t wifiLostSince = 0;
  uint32_t lastWifiRetry = 0;
  uint32_t wifiTurn = 0;         // giliran kandidat WiFi saat tidak ada yang terdengar
  volatile uint8_t lastReason = 0; // alasan putus terakhir dari driver WiFi
  uint16_t wifiDrops = 0;        // berapa kali putus sejak boot
  uint8_t syncFails = 0;         // gagal sambung ke server berturut-turut
  uint32_t lastSyncOk = 0;       // millis() sinkronisasi sukses terakhir
  uint16_t syncOkCount = 0;      // statistik untuk log detak tiap menit
  uint16_t syncFailCount = 0;
  uint32_t syncMsTotal = 0;
  uint32_t loopMaxMs = 0;        // iterasi loop terlama sejak detak terakhir
} st;

// =====================================================================
// Log: Serial + jejak di RAM RTC yang TIDAK terhapus saat restart oleh watchdog/crash/tombol RST.
// Setelah ESP macet lalu restart, baris terakhir sebelum macet dicetak saat boot dan bisa dibaca
// lewat Serial (ketik j) atau http://smartpoultry.local/api/log. Hilang bila listrik benar-benar padam.
// =====================================================================
#include <stdarg.h>
const uint32_t JEJAK_MAGIC = 0x5A17C0DE;
const size_t   JEJAK_SIZE  = 3072;
RTC_NOINIT_ATTR char jejakBuf[JEJAK_SIZE];
RTC_NOINIT_ATTR uint32_t jejakMagic;
RTC_NOINIT_ATTR uint32_t jejakPos;
RTC_NOINIT_ATTR uint32_t jejakWrapped;
portMUX_TYPE jejakLock = portMUX_INITIALIZER_UNLOCKED;
String jejakSebelumnya;  // isi jejak dari boot sebelumnya, disalin saat boot
uint32_t jejakCount = 0; // byte yang ditulis ke jejak sejak boot (untuk kirim yang baru saja ke server)

void jejakAppend(const char* s, size_t n) {
  portENTER_CRITICAL(&jejakLock);
  for (size_t i = 0; i < n; i++) {
    jejakBuf[jejakPos++] = s[i];
    jejakCount++;
    if (jejakPos >= JEJAK_SIZE) { jejakPos = 0; jejakWrapped = 1; }
  }
  portEXIT_CRITICAL(&jejakLock);
}

String jejakText() {
  if (jejakMagic != JEJAK_MAGIC || jejakPos >= JEJAK_SIZE) return "";
  String out;
  portENTER_CRITICAL(&jejakLock);
  uint32_t pos = jejakPos;
  bool wrapped = jejakWrapped == 1;
  portEXIT_CRITICAL(&jejakLock);
  out.reserve(JEJAK_SIZE);
  if (wrapped) for (size_t i = pos; i < JEJAK_SIZE; i++) out += jejakBuf[i];
  for (size_t i = 0; i < pos; i++) out += jejakBuf[i];
  if (wrapped) { int nl = out.indexOf('\n'); if (nl >= 0) out.remove(0, nl + 1); }  // buang baris terpotong
  return out;
}

// Dipanggil paling awal di setup: simpan jejak boot sebelumnya, lalu mulai jejak baru.
void jejakBegin() {
  jejakSebelumnya = jejakText();
  jejakMagic = JEJAK_MAGIC;
  jejakPos = 0;
  jejakWrapped = 0;
}

// Cap waktu: lama menyala + jam WIB (bila sudah sinkron NTP), mis. "[01:02:03 21:15:07]".
void stamp(char* b, size_t n) {
  uint32_t s = millis() / 1000;
  time_t now = time(nullptr);
  if (now > 1700000000) {
    struct tm t;
    localtime_r(&now, &t);
    snprintf(b, n, "[%02lu:%02lu:%02lu %02d:%02d:%02d] ", s / 3600, (s / 60) % 60, s % 60, t.tm_hour, t.tm_min, t.tm_sec);
  } else {
    snprintf(b, n, "[%02lu:%02lu:%02lu] ", s / 3600, (s / 60) % 60, s % 60);
  }
}

// Seperti Serial.printf, plus cap waktu dan disimpan ke jejak. Aman dipanggil dari task event WiFi.
void catat(const char* fmt, ...) {
  char line[320];
  stamp(line, 32);
  size_t h = strlen(line);
  va_list ap;
  va_start(ap, fmt);
  vsnprintf(line + h, sizeof line - h, fmt, ap);
  va_end(ap);
  size_t n = strlen(line);
  if (n && line[n - 1] != '\n' && n < sizeof line - 1) { line[n++] = '\n'; line[n] = 0; }
  Serial.print(line);
  jejakAppend(line, n);
}

String macStr(const uint8_t* m) {
  char b[18];
  snprintf(b, sizeof b, "%02X:%02X:%02X:%02X:%02X:%02X", m[0], m[1], m[2], m[3], m[4], m[5]);
  return b;
}

// =====================================================================
// Relay
// =====================================================================
// save=false hanya saat boot, sebelum Preferences dibuka atau saat memulihkan status tersimpan.
void setLamp(bool on, bool save = true) {
  st.lampOn = on;
  catat("[relay] lampu %s: mulai", on ? "ON" : "OFF");
  digitalWrite(PIN_LAMP, on ? RELAY_ON : RELAY_OFF);
  delay(150);  // tunggu lonjakan saat kontak relay berpindah, lalu catat ESP masih hidup
  catat("[relay] lampu %s: selesai, heap %u", on ? "ON" : "OFF", ESP.getFreeHeap());
  if (save && prefs.getBool("lamp", !on) != on) prefs.putBool("lamp", on);
}

const char* resetReasonName() {
  switch (esp_reset_reason()) {
    case ESP_RST_POWERON:   return "POWERON (listrik baru menyala)";
    case ESP_RST_EXT:       return "EXT (tombol RST)";
    case ESP_RST_SW:        return "SW (restart oleh program)";
    case ESP_RST_PANIC:     return "PANIC (crash)";
    case ESP_RST_INT_WDT:
    case ESP_RST_TASK_WDT:
    case ESP_RST_WDT:       return "WDT (program macet)";
    case ESP_RST_BROWNOUT:  return "BROWNOUT (tegangan drop)";
    case ESP_RST_USB:       return "USB";
    default:                return "LAIN";
  }
}

void setPump(bool on, uint16_t seconds = 0) {
  if (on) {
    uint16_t s = seconds ? seconds : st.pumpMaxS;
    if (s > PUMP_MAX_S) s = PUMP_MAX_S;
    st.pumpUntil = millis() + (uint32_t)s * 1000;
    catat("[pompa] ON %u detik\n", s);
  } else {
    catat("[pompa] OFF");
  }
  st.pumpOn = on;
  catat("[relay] pompa %s: mulai", on ? "ON" : "OFF");
  digitalWrite(PIN_PUMP, on ? RELAY_ON : RELAY_OFF);
  delay(150);  // lonjakan motor pompa 220V paling besar di sini; baris "selesai" = ESP selamat
  catat("[relay] pompa %s: selesai, WiFi %s, heap %u", on ? "ON" : "OFF",
        WiFi.status() == WL_CONNECTED ? "tersambung" : "putus", ESP.getFreeHeap());
}

uint16_t pumpRemainingS() {
  if (!st.pumpOn) return 0;
  int32_t left = (int32_t)(st.pumpUntil - millis());
  return left > 0 ? (left + 999) / 1000 : 0;
}

// =====================================================================
// DFPlayer (UART, protokol 10 byte)
// =====================================================================
void dfSend(uint8_t cmd, uint16_t param = 0) {
  uint8_t b[10] = {0x7E, 0xFF, 0x06, cmd, 0x00,
                   (uint8_t)(param >> 8), (uint8_t)(param & 0xFF), 0, 0, 0xEF};
  uint16_t sum = 0;
  for (int i = 1; i < 7; i++) sum += b[i];
  uint16_t ck = (uint16_t)(0 - sum);
  b[7] = ck >> 8;
  b[8] = ck & 0xFF;
  Serial1.write(b, 10);
  delay(30);  // DFPlayer butuh jeda antar perintah
}

void dfApplyVolume() { dfSend(0x06, map(st.volume, 0, 100, 0, 30)); }
void dfPlayTrack()   { dfSend(0x12, st.track); }   // /mp3/000N.mp3

void setMusic(bool on) {
  st.musicOn = on;
  if (on) { dfApplyVolume(); dfPlayTrack(); }
  else dfSend(0x16);
  catat("[musik] %s lagu %u vol %u%%\n", on ? "ON" : "OFF", st.track, st.volume);
}

void setTrack(uint8_t t) {
  st.track = constrain(t, 1, TRACK_COUNT);
  prefs.putUChar("track", st.track);
  if (st.musicOn) dfPlayTrack();
}

void setVolume(uint8_t v) {
  st.volume = constrain(v, 0, 100);
  prefs.putUChar("volume", st.volume);
  dfApplyVolume();
}

void dfPoll() {
  static uint8_t f[10];
  static int idx = 0;
  while (Serial1.available()) {
    uint8_t b = Serial1.read();
    if (idx == 0 && b != 0x7E) continue;
    f[idx++] = b;
    if (idx < 10) continue;
    idx = 0;
    if (f[9] != 0xEF) continue;
    uint8_t cmd = f[3];
    uint16_t p = (f[5] << 8) | f[6];
    if (cmd == 0x3F) { st.dfReady = true; dfApplyVolume(); }
    else if (cmd == 0x48) { st.dfReady = true; st.dfFiles = p; }
    else if (cmd == 0x3D) {
      // lagu selesai: ulangi lagu yang sama selama musik ON (DFPlayer kadang kirim 2x)
      if (st.musicOn && millis() - st.lastFinish > 1500) dfPlayTrack();
      st.lastFinish = millis();
    }
    else if (cmd == 0x40) catat("[dfplayer] error %u\n", p);
  }
}

// =====================================================================
// SHT30 (I2C 0x44, single shot + CRC)
// =====================================================================
uint8_t crc8(const uint8_t* d, int n) {
  uint8_t c = 0xFF;
  for (int i = 0; i < n; i++) {
    c ^= d[i];
    for (int b = 0; b < 8; b++) c = (c & 0x80) ? (c << 1) ^ 0x31 : (c << 1);
  }
  return c;
}

void readSensor() {
  Wire.beginTransmission(0x44);
  Wire.write(0x24);
  Wire.write(0x00);
  if (Wire.endTransmission() != 0) { st.sensorOk = false; return; }
  delay(20);
  uint8_t d[6];
  if (Wire.requestFrom((uint8_t)0x44, (uint8_t)6) != 6) { st.sensorOk = false; return; }
  for (int i = 0; i < 6; i++) d[i] = Wire.read();
  if (crc8(d, 2) != d[2] || crc8(d + 3, 2) != d[5]) { st.sensorOk = false; return; }
  st.temperatureC = -45.0f + 175.0f * ((d[0] << 8) | d[1]) / 65535.0f;
  st.humidityPercent = 100.0f * ((d[3] << 8) | d[4]) / 65535.0f;
  st.sensorOk = true;
}

// =====================================================================
// Jadwal lampu & musik (butuh jam NTP)
// =====================================================================
int nowMinutes() {
  struct tm t;
  if (!getLocalTime(&t, 10)) return -1;
  return t.tm_hour * 60 + t.tm_min;
}

bool inWindow(uint16_t now, uint16_t on, uint16_t off) {
  if (on == off) return false;
  return on < off ? (now >= on && now < off) : (now >= on || now < off);  // lewat tengah malam
}

// Jadwal hanya bertindak saat jendela berubah, jadi perintah manual tetap dihormati
void runSchedule(Schedule& s, bool isLamp) {
  if (!s.enabled) { s.lastWanted = -1; return; }
  int now = nowMinutes();
  if (now < 0) return;
  int8_t wanted = inWindow(now, s.onMin, s.offMin) ? 1 : 0;
  if (wanted == s.lastWanted) return;
  s.lastWanted = wanted;
  if (isLamp) setLamp(wanted);
  else setMusic(wanted);
}

String hhmm(uint16_t m) {
  char b[6];
  snprintf(b, sizeof b, "%02u:%02u", m / 60, m % 60);
  return b;
}

int parseHHMM(const String& s) {
  int h, m;
  if (sscanf(s.c_str(), "%d:%d", &h, &m) != 2 || h < 0 || h > 23 || m < 0 || m > 59) return -1;
  return h * 60 + m;
}

void saveSchedule(const char* key, const Schedule& s) {
  uint32_t v = (s.enabled ? 1u << 31 : 0) | ((uint32_t)s.onMin << 16) | s.offMin;
  prefs.putUInt(key, v);
}

void loadSchedule(const char* key, Schedule& s) {
  if (!prefs.isKey(key)) return;
  uint32_t v = prefs.getUInt(key);
  s.enabled = v >> 31;
  s.onMin = (v >> 16) & 0x7FFF;
  s.offMin = v & 0xFFFF;
}

// =====================================================================
// WiFi + hotspot setup
// =====================================================================
// WiFi kedua (opsional), mis. WiFi pengembangan di rumah selain WiFi kandang.
#ifndef WIFI_SSID_2
#define WIFI_SSID_2 ""
#define WIFI_PASS_2 ""
#endif

String savedSsid() { return prefs.getString("ssid", WIFI_SSID); }

// Urutan prioritas: WiFi dari hotspot setup (bila ada), WiFi utama, WiFi kedua.
int wifiCandidates(WifiCred* out) {
  int n = 0;
  if (prefs.isKey("ssid")) out[n++] = {prefs.getString("ssid"), prefs.getString("pass")};
  out[n++] = {WIFI_SSID, WIFI_PASS};
  if (strlen(WIFI_SSID_2)) out[n++] = {WIFI_SSID_2, WIFI_PASS_2};
  return n;
}

// Pilih WiFi tersimpan yang terdengar sekarang, sesuai prioritas. Bila tidak ada yang terdengar,
// bergiliran mencoba kandidat ke-turn supaya WiFi yang tersembunyi (hidden SSID) tetap dicoba.
WifiCred pickWifi(uint32_t turn) {
  WifiCred c[3];
  int n = wifiCandidates(c);
  uint32_t t0 = millis();
  int found = WiFi.scanNetworks();
  catat("[wifi] scan: %d jaringan terdengar (%lu ms)", found, millis() - t0);
  // tampilkan WiFi tersimpan yang terdengar beserta kekuatan sinyalnya
  for (int i = 0; i < n; i++)
    for (int j = 0; j < found; j++)
      if (WiFi.SSID(j) == c[i].ssid)
        catat("[wifi]   %s: RSSI %d, kanal %d", c[i].ssid.c_str(), (int)WiFi.RSSI(j), (int)WiFi.channel(j));
  for (int i = 0; i < n; i++)
    for (int j = 0; j < found; j++)
      if (WiFi.SSID(j) == c[i].ssid) { WiFi.scanDelete(); return c[i]; }
  WiFi.scanDelete();
  WifiCred pick = c[turn % n];
  catat("[wifi] tidak ada WiFi tersimpan yang terdengar, coba %s (mungkin tersembunyi)", pick.ssid.c_str());
  return pick;
}

void wifiConnect(uint32_t turn) {
  WiFi.disconnect();  // hentikan percobaan sebelumnya; scan gagal selama STA masih menyambung
  WifiCred w = pickWifi(turn);
  WiFi.begin(w.ssid.c_str(), w.pass.c_str());
  WiFi.setTxPower(WIFI_TX_POWER);
  catat("[wifi] menyambung ke %s ...\n", w.ssid.c_str());
}

void startPortal() {
  if (st.portal) return;
  st.portal = true;
  WiFi.mode(WIFI_AP_STA);  // STA tetap mencoba sambung ulang
  WiFi.softAP(AP_SSID, AP_PASS);
  WiFi.setTxPower(WIFI_TX_POWER);
  dns.start(53, "*", WiFi.softAPIP());
  catat("[wifi] hotspot %s aktif, buka http://%s\n", AP_SSID, WiFi.softAPIP().toString().c_str());
}

void stopPortal() {
  if (!st.portal) return;
  dns.stop();
  WiFi.softAPdisconnect(true);
  WiFi.mode(WIFI_STA);
  st.portal = false;
  catat("[wifi] hotspot dimatikan");
}

// Dipanggil dari task event WiFi. Semua kejadian penting dicatat agar urutan sambung/putus terlihat,
// termasuk HP yang tersambung ke hotspot setup perangkat.
void onWifiEvent(arduino_event_id_t event, arduino_event_info_t info) {
  switch (event) {
    case ARDUINO_EVENT_WIFI_STA_CONNECTED: {
      char ssid[33] = {0};
      memcpy(ssid, info.wifi_sta_connected.ssid, min((size_t)info.wifi_sta_connected.ssid_len, sizeof ssid - 1));
      catat("[wifi] terhubung ke router %s (BSSID %s, kanal %u), menunggu IP...", ssid,
            macStr(info.wifi_sta_connected.bssid).c_str(), info.wifi_sta_connected.channel);
      break;
    }
    case ARDUINO_EVENT_WIFI_STA_GOT_IP:
      catat("[wifi] dapat IP %s dari router", IPAddress(info.got_ip.ip_info.ip.addr).toString().c_str());
      break;
    case ARDUINO_EVENT_WIFI_STA_LOST_IP:
      catat("[wifi] IP hilang (router tidak memperpanjang DHCP)");
      break;
    case ARDUINO_EVENT_WIFI_STA_DISCONNECTED:
      st.lastReason = info.wifi_sta_disconnected.reason;
      catat("[wifi] driver: putus/gagal, alasan %u (%s), RSSI %d", info.wifi_sta_disconnected.reason,
            WiFi.disconnectReasonName((wifi_err_reason_t)info.wifi_sta_disconnected.reason), (int)info.wifi_sta_disconnected.rssi);
      break;
    case ARDUINO_EVENT_WIFI_AP_START:
      catat("[hotspot] hotspot setup menyala");
      break;
    case ARDUINO_EVENT_WIFI_AP_STACONNECTED:
      catat("[hotspot] HP tersambung ke hotspot (MAC %s), total %d", macStr(info.wifi_ap_staconnected.mac).c_str(),
            WiFi.softAPgetStationNum());
      break;
    case ARDUINO_EVENT_WIFI_AP_STAIPASSIGNED:
      catat("[hotspot] HP mendapat IP %s", IPAddress(info.wifi_ap_staipassigned.ip.addr).toString().c_str());
      break;
    case ARDUINO_EVENT_WIFI_AP_STADISCONNECTED:
      catat("[hotspot] HP keluar dari hotspot (MAC %s)", macStr(info.wifi_ap_stadisconnected.mac).c_str());
      break;
    default: break;
  }
}

const char* wifiReasonName() { return WiFi.disconnectReasonName((wifi_err_reason_t)st.lastReason); }

void onWifiConnected() {
  catat("[wifi] tersambung %s, IP %s, RSSI %d\n", WiFi.SSID().c_str(), WiFi.localIP().toString().c_str(), (int)WiFi.RSSI());
  st.wifiLostSince = 0;
  st.syncFails = 0;
  configTime(TZ_OFFSET_S, 0, "pool.ntp.org", "time.google.com");
  MDNS.end();
  if (MDNS.begin(HOSTNAME)) MDNS.addService("http", "tcp", 80);
  // Dengan server: hotspot baru dimatikan sesudah sinkron server berhasil (WiFi bisa tersambung tanpa internet).
  if (!strlen(DEVICE_API_KEY)) stopPortal();
}

void wifiBegin() {
  WiFi.onEvent(onWifiEvent);
  WiFi.mode(WIFI_STA);
  // Modem sleep (bawaan) melewatkan beacon; dengan sinyal lemah router memutus perangkat (BEACON_TIMEOUT).
  // Perangkat ditenagai listrik PLN, jadi WiFi dibiarkan selalu bangun.
  WiFi.setSleep(false);
  WiFi.setHostname(HOSTNAME);
  wifiConnect(0);
  uint32_t t0 = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - t0 < WIFI_CONNECT_TIMEOUT_MS) delay(250);
  if (WiFi.status() == WL_CONNECTED) onWifiConnected();
  else { catat("[wifi] gagal tersambung"); startPortal(); }
}

// Core ESP32 hanya mencoba sambung ulang sekali per kejadian, tanpa scan ulang. Dulu firmware baru ikut
// menyambung ulang setelah hotspot setup aktif (120 + 30 dtk), jadi tiap putus = offline sekitar 2,5 menit.
// Sekarang: 15 dtk setelah putus firmware scan + sambung ulang sendiri, diulang tiap 15 dtk.
void wifiLoop() {
  static bool wasConnected = WiFi.status() == WL_CONNECTED;
  bool connected = WiFi.status() == WL_CONNECTED;
  if (connected && !wasConnected) onWifiConnected();
  if (!connected && wasConnected) {
    st.wifiDrops++;
    catat("[wifi] putus, alasan %u (%s), putus ke-%u sejak boot\n", st.lastReason, wifiReasonName(), st.wifiDrops);
  }
  wasConnected = connected;

  if (connected) return;
  uint32_t now = millis();
  if (!st.wifiLostSince) { st.wifiLostSince = now; st.lastWifiRetry = now; }
  if (now - st.lastWifiRetry > WIFI_RETRY_MS) {
    st.lastWifiRetry = now;
    wifiConnect(++st.wifiTurn);
  }
  if (!st.portal && millis() - st.wifiLostSince > WIFI_LOST_TIMEOUT_MS) startPortal();
}

String num(float v, int dec) { return isnan(v) ? "null" : String(v, dec); }
String jb(bool b) { return b ? "true" : "false"; }

// =====================================================================
// Sinkronisasi server: kirim telemetri, jalankan perintah, lalu ack
// =====================================================================
// POST JSON ke SERVER_URL + path. Mengembalikan kode HTTP (<=0 = gagal sambung).
int serverPost(const String& path, const String& body, String* response) {
  esp_task_wdt_reset();  // satu sinkronisasi bisa berisi beberapa POST (telemetri + ack), masing-masing ~25 dtk maks
  String url = String(SERVER_URL) + path;
  WiFiClient plain;
  WiFiClientSecure secure;
  HTTPClient http;
  http.setConnectTimeout(HTTP_TIMEOUT_MS);
  http.setTimeout(HTTP_TIMEOUT_MS);
  bool ok;
  if (url.startsWith("https://")) {
    secure.setCACert(SERVER_CA);   // sertifikat server wajib diverifikasi
    secure.setHandshakeTimeout(TLS_HANDSHAKE_S);
    ok = http.begin(secure, url);
  } else {
    ok = http.begin(plain, url);   // hanya untuk uji di jaringan lokal
  }
  if (!ok) { catat("[server] %s: alamat server tidak valid", path.c_str()); return -1; }
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", String("Bearer ") + DEVICE_API_KEY);
  uint32_t t0 = millis();
  int code = http.POST(body);
  if (code > 0 && response) *response = http.getString();
  http.end();
  uint32_t ms = millis() - t0;
  // Gagal atau lambat dicatat lengkap; yang normal cukup masuk ringkasan per menit.
  if (code <= 0) catat("[server] %s gagal: %d %s (%lu ms, RSSI %d)", path.c_str(), code,
                       HTTPClient::errorToString(code).c_str(), ms, (int)WiFi.RSSI());
  else if (ms > 3000) catat("[server] %s lambat: HTTP %d dalam %lu ms (RSSI %d)", path.c_str(), code, ms, (int)WiFi.RSSI());
  if (code == 200) { st.syncOkCount++; st.syncMsTotal += ms; } else st.syncFailCount++;
  return code;
}

// Nilai mentah dari objek JSON datar, contoh jsonRaw(o, "id") -> "12". Kosong bila tidak ada.
String jsonRaw(const String& obj, const char* key) {
  String needle = String("\"") + key + "\":";
  int i = obj.indexOf(needle);
  if (i < 0) return "";
  i += needle.length();
  int j = i;
  while (j < (int)obj.length() && obj[j] != ',' && obj[j] != '}') j++;
  String v = obj.substring(i, j);
  v.trim();
  v.replace("\"", "");
  return v;
}

void runCommand(const String& obj) {
  String id = jsonRaw(obj, "id");
  String actuator = jsonRaw(obj, "actuator");
  String on = jsonRaw(obj, "on");
  if (!id.length() || (on != "true" && on != "false")) return;
  bool wanted = on == "true";
  catat("[perintah] #%s dari server: %s %s", id.c_str(), actuator.c_str(), wanted ? "ON" : "OFF");
  const char* error = nullptr;

  if (actuator == "lighting") setLamp(wanted);
  else if (actuator == "water_pump") setPump(wanted);   // tetap mati otomatis setelah pumpMaxS
  else if (actuator == "music") {
    String track = jsonRaw(obj, "track");
    String volume = jsonRaw(obj, "volume");
    if (track.length() && (track.toInt() < 1 || track.toInt() > TRACK_COUNT)) error = "lagu tidak tersedia";
    else {
      if (volume.length()) setVolume(constrain(volume.toInt(), 0, 100));
      if (track.length() && track.toInt() != st.track) setTrack(track.toInt());
      if (wanted != st.musicOn) setMusic(wanted);
    }
  } else error = "aktuator tidak dikenal";

  String ack = error ? String("{\"ok\":false,\"error\":\"") + error + "\"}" : String("{\"ok\":true}");
  int code = serverPost("/api/v1/device/commands/" + id + "/ack", ack, nullptr);
  if (code != 200) catat("[server] ack perintah %s gagal (%d)\n", id.c_str(), code);
}

String telemetryJson() {
  String j = "{";
  // sensor gagal: kirim null, jangan nilai lama
  j += "\"temperature_c\":" + (st.sensorOk ? num(st.temperatureC, 1) : String("null")) + ",";
  j += "\"humidity_pct\":" + (st.sensorOk ? num(st.humidityPercent, 1) : String("null")) + ",";
  j += "\"firmware\":\"" FW_VERSION "\",";
  j += "\"rssi\":" + String(constrain((int)WiFi.RSSI(), -127, 0)) + ",";
  j += "\"actuators\":{\"water_pump\":{\"on\":" + jb(st.pumpOn) + "},\"lighting\":{\"on\":" + jb(st.lampOn) + "},";
  j += "\"music\":{\"on\":" + jb(st.musicOn) + ",\"volume\":" + String(st.volume) + ",\"track\":" + String(st.track) + "}}}";
  return j;
}

String escapeJson(String v);

// Kirim log ke server (halaman admin "Log perangkat"). Sekali sesudah boot: jejak sebelum restart +
// log boot ini. Lalu tiap 10 menit: hanya baris baru (maks. isi jejak 3 KB). Gagal: dicoba lagi nanti.
bool logBootSent = false;
uint32_t logSentCount = 0;   // jejakCount yang sudah terkirim
uint32_t lastLogUpload = 0;

void uploadLog() {
  bool boot = !logBootSent;
  if (!boot && millis() - lastLogUpload < LOG_UPLOAD_MS) return;
  lastLogUpload = millis();
  uint32_t count = jejakCount;
  String text = jejakText();
  if (!boot) {
    uint32_t fresh = count - logSentCount;
    if (fresh == 0) return;
    if (fresh < text.length()) text = text.substring(text.length() - fresh);
  }
  String j = "{\"kind\":\"";
  j += boot ? "boot" : "berkala";
  j += "\",\"firmware\":\"" FW_VERSION "\",\"resetReason\":\"" + escapeJson(resetReasonName()) + "\",";
  j += "\"uptimeS\":" + String(millis() / 1000) + ",";
  if (boot) j += "\"previousLog\":\"" + escapeJson(jejakSebelumnya) + "\",";
  j += "\"log\":\"" + escapeJson(text) + "\"}";
  text = String();
  int code = serverPost("/api/v1/device/log", j, nullptr);
  // 404/400 = server belum mendukung; jangan ulang terus
  if (code == 201 || code == 404 || code == 400) {
    logBootSent = true;
    logSentCount = count;
  } else {
    catat("[server] kirim log gagal (%d)", code);
  }
}

void serverSync() {
  if (!strlen(DEVICE_API_KEY) || WiFi.status() != WL_CONNECTED) return;
  String response;
  int code = serverPost("/api/v1/device/telemetry", telemetryJson(), &response);
  if (code != 200) {
    catat("[server] sinkronisasi gagal (%d), RSSI %d\n", code, (int)WiFi.RSSI());
    // WiFi terlihat tersambung tapi server tak terjangkau (kode <= 0): sambungan macet, sambung ulang WiFi.
    if (code <= 0 && ++st.syncFails >= SYNC_FAILS_RECONNECT) {
      st.syncFails = 0;
      catat("[wifi] server tak terjangkau 1 menit, sambung ulang WiFi");
      wifiConnect(st.wifiTurn);
    }
    return;
  }
  st.syncFails = 0;
  st.lastSyncOk = millis();
  // online lagi: matikan hotspot, kecuali HP masih tersambung (sedang isi WiFi baru)
  if (st.portal && WiFi.softAPgetStationNum() == 0) stopPortal();
  uploadLog();

  int pos = response.indexOf("\"commands\":[");
  if (pos < 0) return;
  int end = response.indexOf(']', pos);
  while (true) {
    int a = response.indexOf('{', pos);
    if (a < 0 || a > end) break;
    int b = response.indexOf('}', a);
    if (b < 0) break;
    runCommand(response.substring(a, b + 1));
    pos = b + 1;
  }
}

// =====================================================================
// HTTP lokal: JSON, endpoint perawatan (wajib API key)
// =====================================================================

String scheduleJson(const Schedule& s) {
  return "{\"enabled\":" + jb(s.enabled) + ",\"on\":\"" + hhmm(s.onMin) + "\",\"off\":\"" + hhmm(s.offMin) + "\"}";
}

String escapeJson(String v);

String statusJson() {
  int now = nowMinutes();
  bool sta = WiFi.status() == WL_CONNECTED;
  String j = "{";
  j += "\"device\":\"smart-poultry\",\"fw\":\"" FW_VERSION "\",";
  j += "\"uptimeS\":" + String(millis() / 1000) + ",\"resetReason\":\"" + resetReasonName() + "\",";
  j += "\"time\":" + (now < 0 ? String("null") : "\"" + hhmm(now) + "\"") + ",";
  j += "\"sensor\":{\"ok\":" + jb(st.sensorOk) + ",\"temperatureC\":" + num(st.temperatureC, 1) +
       ",\"humidityPercent\":" + num(st.humidityPercent, 1) + "},";
  j += "\"lamp\":{\"on\":" + jb(st.lampOn) + "},";
  j += "\"pump\":{\"on\":" + jb(st.pumpOn) + ",\"remainingS\":" + String(pumpRemainingS()) +
       ",\"maxS\":" + String(st.pumpMaxS) + "},";
  j += "\"music\":{\"on\":" + jb(st.musicOn) + ",\"track\":" + String(st.track) + ",\"volume\":" + String(st.volume) +
       ",\"tracks\":" + String(TRACK_COUNT) + ",\"ready\":" + jb(st.dfReady) + "},";
  j += "\"schedule\":{\"lamp\":" + scheduleJson(st.lampSch) + ",\"music\":" + scheduleJson(st.musicSch) + "},";
  j += "\"wifi\":{\"mode\":\"" + String(st.portal ? (sta ? "sta+ap" : "ap") : "sta") + "\",\"ssid\":\"" +
       escapeJson(sta ? WiFi.SSID() : savedSsid()) + "\",\"ip\":\"" + (sta ? WiFi.localIP().toString() : "") +
       "\",\"rssi\":" + (sta ? String(WiFi.RSSI()) : "null") + ",\"drops\":" + String(st.wifiDrops) +
       ",\"lastReason\":\"" + String(st.lastReason) + " " + wifiReasonName() + "\"}";
  j += "}";
  return j;
}

void sendJson(int code, const String& body) { server.send(code, "application/json", body); }
void sendStatus() { sendJson(200, statusJson()); }
void sendError(int code, const String& msg) { sendJson(code, "{\"error\":\"" + msg + "\"}"); }

bool authorized() {
  bool ok = strlen(DEVICE_API_KEY) && server.header("Authorization") == String("Bearer ") + DEVICE_API_KEY;
  catat("[http] %s %s dari %s%s", server.method() == HTTP_GET ? "GET" : "POST", server.uri().c_str(),
        server.client().remoteIP().toString().c_str(), ok ? "" : " DITOLAK (API key salah)");
  if (ok) return true;
  sendError(401, "API key tidak valid");
  return false;
}

// Terima "1/0", "true/false", "on/off"
int argBool(const char* name) {
  if (!server.hasArg(name)) return -1;
  String v = server.arg(name);
  v.toLowerCase();
  if (v == "1" || v == "true" || v == "on") return 1;
  if (v == "0" || v == "false" || v == "off") return 0;
  return -2;
}

void apiLamp() {
  if (!authorized()) return;
  int on = argBool("on");
  if (on < 0) return sendError(400, "parameter on wajib 1 atau 0");
  setLamp(on);
  sendStatus();
}

void apiPump() {
  if (!authorized()) return;
  int on = argBool("on");
  if (on < 0) return sendError(400, "parameter on wajib 1 atau 0");
  long s = server.hasArg("seconds") ? server.arg("seconds").toInt() : 0;
  if (s < 0 || s > PUMP_MAX_S) return sendError(400, "seconds harus 1-600");
  setPump(on, s);
  sendStatus();
}

void apiMusic() {
  if (!authorized()) return;
  if (server.hasArg("track")) {
    long t = server.arg("track").toInt();
    if (t < 1 || t > TRACK_COUNT) return sendError(400, "track harus 1-4");
    setTrack(t);
  }
  if (server.hasArg("volume")) {
    long v = server.arg("volume").toInt();
    if (v < 0 || v > 100) return sendError(400, "volume harus 0-100");
    setVolume(v);
  }
  int on = argBool("on");
  if (on == -2) return sendError(400, "parameter on wajib 1 atau 0");
  if (on >= 0) setMusic(on);
  sendStatus();
}

void apiSchedule() {
  if (!authorized()) return;
  String target = server.arg("target");
  Schedule* s = target == "lamp" ? &st.lampSch : target == "music" ? &st.musicSch : nullptr;
  if (!s) return sendError(400, "target harus lamp atau music");
  int en = argBool("enabled");
  if (en == -2) return sendError(400, "enabled wajib 1 atau 0");
  if (server.hasArg("on")) {
    int m = parseHHMM(server.arg("on"));
    if (m < 0) return sendError(400, "format on harus HH:MM");
    s->onMin = m;
  }
  if (server.hasArg("off")) {
    int m = parseHHMM(server.arg("off"));
    if (m < 0) return sendError(400, "format off harus HH:MM");
    s->offMin = m;
  }
  if (en >= 0) s->enabled = en;
  s->lastWanted = -1;  // terapkan ulang jendela yang baru
  saveSchedule(target == "lamp" ? "schLamp" : "schMusic", *s);
  sendStatus();
}

void apiPumpConfig() {
  if (!authorized()) return;
  long s = server.arg("maxS").toInt();
  if (s < 1 || s > PUMP_MAX_S) return sendError(400, "maxS harus 1-600");
  st.pumpMaxS = s;
  prefs.putUShort("pumpMaxS", st.pumpMaxS);
  sendStatus();
}

void apiAllOff() {
  if (!authorized()) return;
  setLamp(false);
  setPump(false);
  setMusic(false);
  sendStatus();
}

void apiWifiReset() {
  if (!authorized()) return;
  prefs.remove("ssid");
  prefs.remove("pass");
  sendJson(200, "{\"ok\":true,\"message\":\"WiFi kembali ke default, restart\"}");
  delay(500);
  ESP.restart();
}

// ---------- halaman hotspot setup ----------
const char PORTAL_HTML[] PROGMEM = R"HTML(<!doctype html><html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Smart Poultry Setup</title>
<style>body{font:16px system-ui,sans-serif;max-width:420px;margin:32px auto;padding:0 16px;color:#1b1c19}
h1{font-size:20px;color:#006B35}label{display:block;margin:14px 0 4px;font-weight:600}
input,select{width:100%;padding:10px;border:1px solid #ccc;border-radius:8px;font-size:16px;box-sizing:border-box}
button{margin-top:18px;width:100%;padding:12px;border:0;border-radius:8px;background:#006B35;color:#fff;font-size:16px}
p{color:#5b6157;font-size:14px}</style></head><body>
<h1>Smart Poultry: atur WiFi</h1>
<p>Perangkat belum tersambung ke WiFi. Pilih jaringan lalu simpan. Perangkat akan restart.</p>
<form method="POST" action="/wifi">
<label for="s">Nama WiFi (SSID)</label><select id="s" name="ssid">%OPTIONS%</select>
<label for="m">Atau ketik manual</label><input id="m" name="ssidManual" placeholder="kosongkan jika memilih di atas">
<label for="p">Password</label><input id="p" name="pass" type="password">
<button type="submit">Simpan &amp; sambungkan</button></form></body></html>)HTML";

String escapeText(String v) {
  v.replace("&", "&amp;"); v.replace("<", "&lt;"); v.replace(">", "&gt;"); v.replace("\"", "&quot;");
  return v;
}

String escapeJson(String v) {
  String out;
  out.reserve(v.length() + 32);
  for (size_t i = 0; i < v.length(); i++) {
    char c = v[i];
    if (c == '\\' || c == '"') { out += '\\'; out += c; }
    else if (c == '\n') out += "\\n";
    else if (c == '\t') out += "\\t";
    else if ((uint8_t)c < 0x20) continue;  // \r dan karakter kontrol lain dibuang
    else out += c;
  }
  return out;
}

void handleRoot() {
  if (!st.portal) {
    server.send(200, "text/plain", "Smart Poultry " FW_VERSION " aktif. API: /api/status");
    return;
  }
  catat("[hotspot] HP %s membuka halaman setup WiFi", server.client().remoteIP().toString().c_str());
  String opts;
  int n = WiFi.scanNetworks();
  for (int i = 0; i < n; i++) {
    String s = WiFi.SSID(i);
    if (s.length()) opts += "<option>" + escapeText(s) + "</option>";
  }
  WiFi.scanDelete();
  String page = FPSTR(PORTAL_HTML);
  page.replace("%OPTIONS%", opts.length() ? opts : "<option value=''>(tidak ada jaringan)</option>");
  server.send(200, "text/html", page);
}

void handleWifiSave() {
  String ssid = server.arg("ssidManual");
  ssid.trim();
  if (!ssid.length()) ssid = server.arg("ssid");
  if (!ssid.length()) { server.send(400, "text/plain", "SSID kosong"); return; }
  prefs.putString("ssid", ssid);
  prefs.putString("pass", server.arg("pass"));
  catat("[hotspot] WiFi baru disimpan dari HP: %s, restart", ssid.c_str());
  server.send(200, "text/html", "<meta charset='utf-8'><p style='font:16px sans-serif'>Tersimpan. Perangkat restart dan menyambung ke <b>" + escapeText(ssid) + "</b>.</p>");
  delay(1000);
  ESP.restart();
}

void handleNotFound() {
  if (st.portal) {  // captive portal: arahkan semua ke halaman setup
    server.sendHeader("Location", "http://" + WiFi.softAPIP().toString() + "/");
    server.send(302);
    return;
  }
  sendError(404, "endpoint tidak ada");
}

void setupServer() {
  server.on("/", HTTP_GET, handleRoot);
  server.on("/wifi", HTTP_POST, handleWifiSave);
  static const char* headers[] = {"Authorization"};
  server.collectHeaders(headers, 1);
  server.on("/api/status", HTTP_GET, []() { if (authorized()) sendStatus(); });
  // Jejak log: boot sebelumnya (sebelum restart/macet) + boot sekarang, teks biasa.
  server.on("/api/log", HTTP_GET, []() {
    if (!authorized()) return;
    server.send(200, "text/plain; charset=utf-8", String("=== jejak sebelum restart terakhir (") + resetReasonName() + ") ===\n" +
      (jejakSebelumnya.length() ? jejakSebelumnya : String("(kosong: listrik sempat padam atau baru di-flash)\n")) +
      "\n=== sejak boot ini ===\n" + jejakText());
  });
  server.on("/api/lamp", HTTP_POST, apiLamp);
  server.on("/api/pump", HTTP_POST, apiPump);
  server.on("/api/pump/config", HTTP_POST, apiPumpConfig);
  server.on("/api/music", HTTP_POST, apiMusic);
  server.on("/api/schedule", HTTP_POST, apiSchedule);
  server.on("/api/all-off", HTTP_POST, apiAllOff);
  server.on("/api/wifi/reset", HTTP_POST, apiWifiReset);
  server.onNotFound(handleNotFound);
  server.begin();
}

// =====================================================================
// Perintah Serial (untuk uji tanpa website)
// =====================================================================
void serialCommand(char c) {
  switch (c) {
    case 'l': setLamp(!st.lampOn); break;
    case 'p': setPump(!st.pumpOn); break;
    case 'm': setMusic(!st.musicOn); break;
    case '1': case '2': case '3': case '4': setTrack(c - '0'); if (!st.musicOn) setMusic(true); break;
    case '+': setVolume(min(100, st.volume + 10)); catat("[musik] vol %u%%\n", st.volume); break;
    case '-': setVolume(max(0, st.volume - 10)); catat("[musik] vol %u%%\n", st.volume); break;
    case '0': setLamp(false); setPump(false); setMusic(false); break;
    case 's': Serial.println(statusJson()); break;
    case 'j':
      Serial.printf("=== jejak sebelum restart terakhir (%s) ===\n", resetReasonName());
      Serial.print(jejakSebelumnya.length() ? jejakSebelumnya : String("(kosong)\n"));
      Serial.println("=== sejak boot ini ===");
      Serial.print(jejakText());
      break;
    case 'w': startPortal(); break;
    case '\n': case '\r': case ' ': break;
    default: Serial.println("l=lampu p=pompa m=musik 1-4=lagu +/-=volume 0=semua OFF s=status j=jejak log w=hotspot");
  }
}

// =====================================================================
void setup() {
  // Arduino-ESP32 3.x mengabaikan digitalWrite sebelum pinMode, dan pinMode(OUTPUT) mulai di LOW
  // (= relay aktif-LOW MENYALA). Akibatnya dulu lampu/pompa menyala sejak boot padahal status
  // terlapor mati. Jadi: jadikan OUTPUT dulu, langsung paksa OFF lewat setLamp/setPump supaya
  // pin dan status yang dilaporkan ke server selalu sama.
  jejakBegin();  // sebelum log apa pun: simpan jejak boot sebelumnya
  pinMode(PIN_LAMP, OUTPUT);
  pinMode(PIN_PUMP, OUTPUT);
  setLamp(false, false);
  setPump(false);

  Serial.begin(115200);
  Serial1.begin(9600, SERIAL_8N1, DF_RX, DF_TX);
  Wire.begin(PIN_SDA, PIN_SCL);
  Wire.setClock(100000);
  delay(1500);
  catat("=== Smart Poultry " FW_VERSION " ===");
  catat("[boot] alasan restart: %s", resetReasonName());
  if (jejakSebelumnya.length()) {
    // Baris terakhir di sini = hal terakhir yang dikerjakan ESP sebelum macet/restart.
    Serial.println("----- jejak sebelum restart (baris terakhir = sebelum macet) -----");
    Serial.print(jejakSebelumnya);
    Serial.println("----- akhir jejak -----");
  }

  prefs.begin("poultry", false);
  // Lampu kembali ke status terakhir sebelum restart (listrik padam, brownout, crash). Dulu lampu selalu
  // mati setelah restart, jadi terlihat "mati sendiri". Pompa sengaja tidak dipulihkan demi keamanan.
  if (prefs.getBool("lamp", false)) {
    catat("[boot] lampu dipulihkan ke ON");
    setLamp(true, false);
  }
  st.track = constrain(prefs.getUChar("track", 1), 1, TRACK_COUNT);
  st.volume = constrain(prefs.getUChar("volume", 100), 0, 100);
  st.pumpMaxS = constrain(prefs.getUShort("pumpMaxS", PUMP_DEFAULT_S), 1, PUMP_MAX_S);
  loadSchedule("schLamp", st.lampSch);
  loadSchedule("schMusic", st.musicSch);

  // DFPlayer punya daya sendiri dan tidak ikut reset saat ESP32 restart: hentikan lagu yang mungkin
  // masih berputar supaya sesuai status musik = mati.
  dfSend(0x16);
  dfApplyVolume();
  dfSend(0x48);  // minta jumlah file, sekaligus cek DFPlayer hidup
  readSensor();

  wifiBegin();
  setupServer();

  // Watchdog untuk task loop: restart bila loop macet. Dipasang setelah wifiBegin (boleh blok 30 dtk).
  esp_task_wdt_config_t wdt = { .timeout_ms = LOOP_WDT_MS, .idle_core_mask = 0, .trigger_panic = true };
  if (esp_task_wdt_reconfigure(&wdt) != ESP_OK) esp_task_wdt_init(&wdt);
  esp_task_wdt_add(NULL);
  st.lastSyncOk = millis();
  Serial.println("Ketik ? untuk daftar perintah Serial");
}

// Ringkasan tiap menit: bukti ESP masih hidup dan kondisi WiFi/server/memori saat itu.
void heartbeat() {
  bool sta = WiFi.status() == WL_CONNECTED;
  uint32_t avg = st.syncOkCount ? st.syncMsTotal / st.syncOkCount : 0;
  catat("[detak] WiFi %s %s RSSI %d | server ok %u gagal %u, rata2 %lu ms, sukses terakhir %lus lalu | heap %u (min %u) | loop maks %lu ms | lampu %s pompa %s",
        sta ? "OK" : "PUTUS", sta ? WiFi.SSID().c_str() : "-", sta ? (int)WiFi.RSSI() : 0,
        st.syncOkCount, st.syncFailCount, avg, (millis() - st.lastSyncOk) / 1000,
        ESP.getFreeHeap(), ESP.getMinFreeHeap(), st.loopMaxMs, st.lampOn ? "ON" : "OFF", st.pumpOn ? "ON" : "OFF");
  st.syncOkCount = st.syncFailCount = 0;
  st.syncMsTotal = 0;
  st.loopMaxMs = 0;
}

void loop() {
  esp_task_wdt_reset();
  static uint32_t loopStart = millis();
  uint32_t took = millis() - loopStart;  // lama putaran sebelumnya
  loopStart = millis();
  if (took > st.loopMaxMs) st.loopMaxMs = took;
  if (took > 5000) catat("[loop] satu putaran tertahan %lu ms", took);
  static uint32_t lastBeat = 0;
  if (millis() - lastBeat >= 60000) { lastBeat = millis(); heartbeat(); }
  // Server tak terjangkau 10 menit padahal tidak ada yang memakai hotspot setup: tumpukan WiFi kemungkinan
  // macet setelah gangguan listrik; restart (lampu dipulihkan, pompa aman mati).
  if (strlen(DEVICE_API_KEY) && millis() - st.lastSyncOk > NO_SYNC_RESTART_MS && WiFi.softAPgetStationNum() == 0) {
    catat("[wifi] 10 menit tanpa server, restart perangkat");
    delay(200);
    ESP.restart();
  }
  if (strlen(DEVICE_API_KEY) && !st.portal && millis() - st.lastSyncOk > NO_SERVER_PORTAL_MS) {
    catat("[wifi] server/internet tak terjangkau 3 menit (WiFi %s), nyalakan hotspot",
          WiFi.status() == WL_CONNECTED ? "tersambung" : "putus");
    startPortal();
  }
  server.handleClient();
  if (st.portal) dns.processNextRequest();
  wifiLoop();
  dfPoll();

  if (Serial.available()) serialCommand(Serial.read());

  if (st.pumpOn && pumpRemainingS() == 0) {
    catat("[pompa] batas waktu tercapai");
    setPump(false);
  }

  static uint32_t lastSensor = 0;
  if (millis() - lastSensor >= SENSOR_INTERVAL_MS) {
    lastSensor = millis();
    readSensor();
  }

  static uint32_t lastSync = 0;
  if (millis() - lastSync >= SYNC_INTERVAL_MS) {
    lastSync = millis();
    serverSync();
  }

  static uint32_t lastSchedule = 0;
  if (millis() - lastSchedule >= 5000) {
    lastSchedule = millis();
    runSchedule(st.lampSch, true);
    runSchedule(st.musicSch, false);
  }
}
