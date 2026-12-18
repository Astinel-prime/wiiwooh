\# Android Motion Sensor Test Report



\## Device Information



\- Contributor: @partyybhaa

\- Device: Nothing Phone (2a)

\- Android version: 16

\- Chrome version: 158.0.8127.107

\- Test date: 18 December 2026

\- Orientation: Landscape

\- Charging port: Right

\- Top of phone: Left



\## HTTPS and Certificate Setup



1\. Installed mkcert v1.4.4 on Windows using winget.

2\. Created and installed the local CA using mkcert -install.

3\. Generated HTTPS certificates for localhost and the laptop's LAN IP.

4\. Transferred rootCA.pem to the Android phone using WhatsApp.

5\. Initially installed it as a Wi-Fi certificate by mistake.

6\. Corrected the installation by selecting CA certificate.

7\. Started the development server and opened motion-test.html

&#x20;  in Android Chrome.



A terminal restart alone did not make mkcert available.

Refreshing the PowerShell PATH resolved the issue.



\## Permission Results



\- Secure context: true

\- Orientation permission: granted

\- Motion permission: granted

\- Permission popup: Not recalled

\- Orientation and motion events were received successfully.



\## Tilt Test



| Movement | Beta (degrees) | Gamma (degrees) |

|----------|---------------:|----------------:|

| Neutral  | 3.1            | -0.2            |

| Left     | -33.7          | 5.7             |

| Right    | 24.2           | 1.6             |

| Forward  | -0.5           | -32.6           |

| Backward | 1.4            | 31.6            |



Left and right movement primarily affected beta.

Forward and backward movement primarily affected gamma.



\## Swing Test



Highest observed absolute rotation rates from the

17.8-second screen recording:



| Parameter | Observed peak (degrees/second) |

|-----------|-------------------------------:|

| rotA      | 26                             |

| rotB      | 52                             |

| rotG      | 9                              |



These values represent the highest readings visible in

the recording, rather than guaranteed hardware peaks.



\## Conclusion



Android Chrome successfully received orientation and

motion sensor data on the Nothing Phone (2a) over HTTPS.

Both orientation axes responded to physical movements.



A screen recording is provided in the pull request.

