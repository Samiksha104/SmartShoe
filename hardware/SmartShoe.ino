//=====================================================
// SMART SHOE - 4 ULTRASONIC SENSORS + 3 MOTORS + BUZZER
//=====================================================

//--------------- DOWN SENSOR -----------------
#define DOWN_TRIG   23
#define DOWN_ECHO   22

//--------------- FRONT SENSOR ----------------
#define FRONT_TRIG  5
#define FRONT_ECHO  18

//--------------- LEFT SENSOR -----------------
#define LEFT_TRIG   19
#define LEFT_ECHO   17

//--------------- RIGHT SENSOR ----------------
#define RIGHT_TRIG  16
#define RIGHT_ECHO  4

//--------------- BUZZER ----------------------
#define BUZZER_PIN 21

//--------------- MOTORS ----------------------
#define FRONT_MOTOR 25
#define LEFT_MOTOR  27
#define RIGHT_MOTOR 26

//--------------------------------------------------
// Function to read distance
//--------------------------------------------------

float getDistance(int trigPin, int echoPin)
{
  digitalWrite(trigPin, LOW);
  delayMicroseconds(2);

  digitalWrite(trigPin, HIGH);
  delayMicroseconds(10);

  digitalWrite(trigPin, LOW);

  long duration = pulseIn(echoPin, HIGH, 30000);

  if (duration == 0)
    return -1;

  return duration * 0.0343 / 2.0;
}

//--------------------------------------------------
// Active Buzzer Function
//--------------------------------------------------

void beep(int time_ms)
{
  for (int i = 0; i < time_ms; i++)
  {
    digitalWrite(BUZZER_PIN, HIGH);
    delayMicroseconds(500);

    digitalWrite(BUZZER_PIN, LOW);
    delayMicroseconds(500);
  }
}

//--------------------------------------------------
// Motor vibration function
//--------------------------------------------------

void vibrateMotor(int pin, int time_ms)
{
  digitalWrite(pin, HIGH);
  delay(time_ms);
  digitalWrite(pin, LOW);
}

//--------------------------------------------------

void setup()
{
  Serial.begin(115200);

  pinMode(DOWN_TRIG, OUTPUT);
  pinMode(DOWN_ECHO, INPUT);

  pinMode(FRONT_TRIG, OUTPUT);
  pinMode(FRONT_ECHO, INPUT);

  pinMode(LEFT_TRIG, OUTPUT);
  pinMode(LEFT_ECHO, INPUT);

  pinMode(RIGHT_TRIG, OUTPUT);
  pinMode(RIGHT_ECHO, INPUT);

  pinMode(BUZZER_PIN, OUTPUT);

  pinMode(FRONT_MOTOR, OUTPUT);
  pinMode(LEFT_MOTOR, OUTPUT);
  pinMode(RIGHT_MOTOR, OUTPUT);

  digitalWrite(BUZZER_PIN, LOW);

  digitalWrite(FRONT_MOTOR, LOW);
  digitalWrite(LEFT_MOTOR, LOW);
  digitalWrite(RIGHT_MOTOR, LOW);

  Serial.println("===== SMART SHOE STARTED =====");
}

//--------------------------------------------------

void loop()
{
  float down = getDistance(DOWN_TRIG, DOWN_ECHO);
  delay(30);

  float front = getDistance(FRONT_TRIG, FRONT_ECHO);
  delay(30);

  float left = getDistance(LEFT_TRIG, LEFT_ECHO);
  delay(30);

  float right = getDistance(RIGHT_TRIG, RIGHT_ECHO);

  Serial.println("--------------------------------");

  Serial.print("DOWN  : ");
  if (down == -1)
    Serial.println("No Echo");
  else
  {
    Serial.print(down);
    Serial.println(" cm");
  }

  Serial.print("FRONT : ");
  if (front == -1)
    Serial.println("No Echo");
  else
  {
    Serial.print(front);
    Serial.println(" cm");
  }

  Serial.print("LEFT  : ");
  if (left == -1)
    Serial.println("No Echo");
  else
  {
    Serial.print(left);
    Serial.println(" cm");
  }

  Serial.print("RIGHT : ");
  if (right == -1)
    Serial.println("No Echo");
  else
  {
    Serial.print(right);
    Serial.println(" cm");
  }

  //===========================================
  // DOWN SENSOR -> BUZZER
  //===========================================

  if (down != -1 && down <= 15)
  {
    digitalWrite(BUZZER_PIN, LOW);
  }
  else if (down > 15 && down <= 30)
  {
    beep(80);
    delay(500);
  }
  else if (down > 30 && down <= 60)
  {
    beep(120);
    delay(250);
  }
  else if (down > 60 || down == -1)
  {
    beep(200);
    delay(80);
  }

  //===========================================
  // FRONT MOTOR
  //===========================================

  if (front != -1)
  {
    if (front <= 30)
    {
      vibrateMotor(FRONT_MOTOR, 300);
    }
    else if (front <= 60)
    {
      vibrateMotor(FRONT_MOTOR, 150);
    }
  }

  //===========================================
  // LEFT MOTOR
  //===========================================

  if (left != -1)
  {
    if (left <= 30)
    {
      vibrateMotor(LEFT_MOTOR, 300);
    }
    else if (left <= 60)
    {
      vibrateMotor(LEFT_MOTOR, 150);
    }
  }

  //===========================================
  // RIGHT MOTOR
  //===========================================

  if (right != -1)
  {
    if (right <= 30)
    {
      vibrateMotor(RIGHT_MOTOR, 300);
    }
    else if (right <= 60)
    {
      vibrateMotor(RIGHT_MOTOR, 150);
    }
  }

  delay(50);
}
