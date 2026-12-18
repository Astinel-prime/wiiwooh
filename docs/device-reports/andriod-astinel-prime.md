Phone Model- Poco M6 Pro 
Android Version: Android 15
Chrome Version: 143.0.7499.146


# Motion Sensor Test Data

## Motion Sensor Readings

| Page | Beta (°) | Gamma (°) | Rot Alpha (°) | Rot Beta (°) | Rot Gamma (°) | Orientation Events | Motion Events |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | -61.8 | -2.9 | -6 | -11 | 0 | 2174 | 3017 |
| 2 | 124.1 | -28.5 | 6 | 7 | -2 | 2016 | 2856 |
| 3 | 52.0 | 3.4 | -7 | 8 | -3 | 2327 | 3179 |
| 4 | 31.2 | 9.1 | 9 | 4 | -1 | 1861 | 2682 |
| 5 | 18.6 | 2.3 | 2 | 4 | -2 | 1748 | 2550 |
| 6 | 27.2 | 1.9 | 7 | -3 | 1 | 1583 | 2370 |
| 7 | 3.6 | -6.2 | -1 | 6 | -36 | 1438 | 2208 |
| 8 | 8.8 | -0.5 | -3 | 2 | 2 | 1232 | 1980 |
| 9 | 176.8 | 6.2 | 12 | 16 | -6 | 1064 | 1794 |

## Test Environment

| Parameter | Observed Result |
|---|---|
| Secure Context | `true` |
| Status | No permission needed |
| Device | Android phone |
| Protocol | HTTPS |
| Port | 5173 |

## Observations

1. **HTTPS working:** All screenshots show `Secure context: true`.
2. **Motion detection working:** Both orientation and motion event counters are increasing.
3. **Sensor response:** Beta and Gamma values vary across screenshots, indicating changes in device orientation.
4. **Event counts:** Orientation events range from 1,064 to 2,327, while motion events range from 1,794 to 3,179.


Certificate Steps: Shared to certificate to phone
Followed instructions and open CA certificates
chose the file and allowed permission
