#include <math.h> // Diperlukan untuk log, isnan/isinf
#include <Arduino.h> // Diperlukan untuk dtostrf
#include <Servo.h>   // Diperlukan untuk kontrol Servo

// --- Definisi Pin ---
#define BUZZER_PIN 10     // Buzzer terhubung ke pin digital 10
#define CDS_PIN A1        // Sensor Cahaya (CDS) terhubung ke pin analog 1
#define NTC_PIN A0        // Sensor NTC (Thermistor) terhubung ke pin analog 0
#define IR_SENSOR_KANDANG_SAPI_PIN A2 // Sensor IR (Kandang Sapi) terhubung ke pin analog 2
#define LED_PIN 6        // LED terhubung ke pin digital 6
#define IR_SENSOR_PIN A3  // Sensor IR (Pintu) terhubung ke pin analog 3
#define SERVO_PIN 8      // Servo (Pintu) terhubung ke pin digital 8
#define SERVO_KANDANG_SAPI_PIN 9 // Servo (Kandang Sapi) terhubung ke pin digital 9
#define MQ2_PIN A4        // Sensor MQ2 (Gas) terhubung ke pin analog A4

// Variabel untuk pengiriman data non-blocking
unsigned long previousMillis = 0;
const long interval = 1000; // Kirim data setiap 1 detik
bool isBuzzerActive = false; // Tambahkan variabel status buzzer
unsigned long buzzerOffDelayStart = 0; // Waktu mulai penundaan mematikan buzzer
const long buzzerOffDuration = 3000; // Durasi penundaan mematikan buzzer (3 detik)
int lastLightState = -1; // Tambahkan variabel untuk melacak status cahaya sebelumnya

// Konstanta untuk NTC (perlu dikalibrasi sesuai termistor Anda)
// Ini adalah nilai umum untuk termistor 10kOhm B3950
const float SERIES_RESISTOR = 10000; // Resistor seri 10kOhm
const float NOMINAL_RESISTANCE = 10000; // Resistansi NTC pada suhu nominal (25C)
const float NOMINAL_TEMPERATURE = 25; // Suhu nominal dalam Celsius
const float B_VALUE = 3950; // B-value dari termistor

// Objek Servo
Servo myServo;
int currentServoPos = 0; // Melacak posisi servo saat ini
Servo myServoKandangSapi;

void setup() {
  // Mulai komunikasi serial
  Serial.begin(9600);

  // Atur mode pin
  pinMode(BUZZER_PIN, OUTPUT);
  pinMode(LED_PIN, OUTPUT); // Single LED
  pinMode(IR_SENSOR_PIN, INPUT); // Atur pin IR (Pintu) sebagai input
  pinMode(IR_SENSOR_KANDANG_SAPI_PIN, INPUT); // Atur pin IR (Kandang Sapi) sebagai input

  // Pasang servo ke pin
  myServo.attach(SERVO_PIN);
  myServo.write(0); // Atur posisi awal servo (Pintu) ke 0 derajat
  myServoKandangSapi.attach(SERVO_KANDANG_SAPI_PIN);
  myServoKandangSapi.write(360); // Atur posisi awal servo (Kandang Sapi) ke 0 derajat

  // Pastikan buzzer mati saat pertama kali dinyalakan
  noTone(BUZZER_PIN); // Gunakan noTone untuk memastikan tidak ada suara
}

void loop() {
  handleSerialCommands(); // Handle incoming serial commands

  // Kirim data sensor ke server setiap 'interval' waktu
  unsigned long currentMillis = millis();
  if (currentMillis - previousMillis >= interval) {
    previousMillis = currentMillis;
    sendSensorData();
  }

  // Baca nilai dari sensor CDS
  int cdsValue = analogRead(CDS_PIN);

  // Tentukan status terang/gelap (0 = gelap, 1 = terang)
  int lightState = (cdsValue < 500) ? 1 : 0;

  // Kontrol buzzer berdasarkan lightState
  if (lightState == 0) { // Gelap (Malam)
    if (lastLightState == 1 || lastLightState == -1) { // Transisi dari terang ke gelap, atau pertama kali gelap
      tone(BUZZER_PIN, 65, 3000); // Mainkan nada 65Hz selama 3 detik
      isBuzzerActive = true;
    }
    buzzerOffDelayStart = 0; // Reset penundaan jika kembali gelap
  } else { // Terang (Siang)
    if (isBuzzerActive) {
      if (buzzerOffDelayStart == 0) { // Baru saja menjadi terang, mulai hitung mundur
        buzzerOffDelayStart = currentMillis;
      }
      
      // Jika penundaan sudah selesai, matikan buzzer
      if (currentMillis - buzzerOffDelayStart >= buzzerOffDuration) {
        noTone(BUZZER_PIN); // Matikan nada
        isBuzzerActive = false;
        buzzerOffDelayStart = 0; // Reset untuk siklus berikutnya
      }
    }
  }

  lastLightState = lightState; // Perbarui status cahaya sebelumnya

  // Kontrol LED berdasarkan lightState
  if (lightState == 0) { // Gelap (Malam)
    digitalWrite(LED_PIN, HIGH);
  } else { // Terang (Siang)
    digitalWrite(LED_PIN, LOW);
  }

  // Baca status sensor IR (Pintu)
  int irState = analogRead(IR_SENSOR_PIN);
  Serial.print("Nilai Sensor IR Pintu: ");
  Serial.println(irState); // Tambahkan ini untuk debugging di Serial Monitor

  // Kontrol Servo (Pintu) berdasarkan status IR
  if (irState >= 500) { // Sensor IR mendeteksi sesuatu (nilai analog di atas ambang batas)
    if (currentServoPos != 0) {
      Serial.println(">>> Objek terdeteksi. Menutup pintu."); // DEBUG
      myServo.write(0); // Gerakkan servo ke 0 derajat
      currentServoPos = 0;
      Serial.println("IR Detected"); // Kirim pesan deteksi IR
    }
  } else { // Sensor IR tidak mendeteksi apa-apa
    if (currentServoPos != 90) {
      Serial.println(">>> Tidak ada objek. Membuka pintu."); // DEBUG
      myServo.write(90); // Gerakkan servo kembali ke 90 derajat
      currentServoPos = 90;
      Serial.println("Servo Opened"); // Kirim pesan ketika servo terbuka
    }
  }

  // Baca status sensor IR (Kandang Sapi)
  int irStateKandangSapi = analogRead(IR_SENSOR_KANDANG_SAPI_PIN);
  // Kontrol Servo (Kandang Sapi) berdasarkan status IR
  if (irStateKandangSapi >= 400) { // Sensor IR mendeteksi objek (nilai analog di atas ambang batas)
    myServoKandangSapi.write(0); // Gerakkan servo ke 0 derajat (tertutup)
  } else { // Sensor IR tidak mendeteksi apa-apa
    myServoKandangSapi.write(90); // Gerakkan servo kembali ke 90 derajat (terbuka)
  }
}

void handleSerialCommands() {
  if (Serial.available() > 0) {
    String command = Serial.readStringUntil('\n');
    command.trim(); // Remove any whitespace
    // No commands are currently handled
  }
}

// Fungsi untuk mengirim data sensor ke server Node.js
void sendSensorData() {
  // Baca nilai dari sensor CDS
  int cdsValue = analogRead(CDS_PIN);

  // Tentukan status terang/gelap (0 = gelap, 1 = terang)
  int lightState = (cdsValue < 500) ? 0 : 1;

  // Baca nilai dari sensor NTC
  int ntcAnalogValue = analogRead(NTC_PIN);

  float steinhart = 0.0; // Inisialisasi dengan nilai default

  // Hanya lakukan perhitungan jika ntcAnalogValue tidak nol untuk menghindari pembagian dengan nol
  if (ntcAnalogValue > 0) {
    // Konversi nilai analog NTC ke resistansi
    float resistance = SERIES_RESISTOR / (1023.0 / ntcAnalogValue - 1);

    // Konversi resistansi ke suhu menggunakan rumus Steinhart-Hart
    steinhart = resistance / NOMINAL_RESISTANCE; // (R/Ro)
    steinhart = log(steinhart); // ln(R/Ro)
    steinhart /= B_VALUE; // 1/B * ln(R/Ro)
    steinhart += 1.0 / (NOMINAL_TEMPERATURE + 273.15); // + (1/To)
    steinhart = 1.0 / steinhart; // Invert
    steinhart -= 273.15; // Konversi dari Kelvin ke Celsius

    // Validasi hasil: jika NaN atau Infinity, set ke nilai default
    if (isnan(steinhart) || isinf(steinhart)) {
      steinhart = 0.0; // Atau nilai lain yang menunjukkan error
    }
  } else {
    // Jika ntcAnalogValue adalah 0, suhu tidak dapat dihitung, set ke 0.0
    steinhart = 0.0;
  }

  // --- DEBUG NTC ---
  Serial.print("NTC Analog: ");
  Serial.print(ntcAnalogValue);
  Serial.print(", Resistance: ");
  Serial.print(SERIES_RESISTOR / (1023.0 / (ntcAnalogValue > 0 ? ntcAnalogValue : 1) - 1)); // Hindari pembagian dengan nol di debug
  Serial.print(", Temperature: ");
  Serial.println(steinhart);
  // --- END DEBUG NTC ---

  // Buat buffer untuk menampung string suhu NTC
  char tempNTC_str[10]; // Cukup besar untuk menampung suhu seperti "-12.34"

  // Konversi float steinhart ke string menggunakan dtostrf
  dtostrf(steinhart, 4, 2, tempNTC_str); // 4 = lebar total, 2 = angka desimal

  // --- DEBUG dtostrf ---
  Serial.print("dtostrf output (tempNTC_str): ");
  Serial.println(tempNTC_str);
  // --- END DEBUG dtostrf ---

  // Baca status sensor IR (lagi, karena dibutuhkan untuk pengiriman)
  int irState = analogRead(IR_SENSOR_PIN);

  // Baca nilai dari sensor MQ2
  int mq2Value = analogRead(MQ2_PIN);

  // Buat buffer untuk menampung string data
  char dataString[150]; // Ukuran buffer diperbesar untuk menampung data NTC dan MQ2

  // Format string dengan data A1, light, tempNTC, irState, servoPos, dan mq2Value
  snprintf(dataString, sizeof(dataString), "A1:%d,light:%d,tempNTC:%s,irState:%d,servoPos:%d,mq2:%d",
           cdsValue,
           lightState,
           tempNTC_str,
           irState,
           currentServoPos,
           mq2Value);

  // Kirim string ke server
  Serial.println(dataString);
}