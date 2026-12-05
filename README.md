# 현정♡경주 결혼준비

모바일에서 예식장 위치, 비용, 일정을 확인하는 정적 PWA입니다. 빌드와 API 키 없이 프로젝트 디렉터리를 정적 서버로 제공하면 됩니다.

```sh
python -m http.server 3000
```

PWA 설치는 HTTPS 또는 localhost에서 지원됩니다. iPhone Safari에서는 공유 메뉴의 **홈 화면에 추가**를 사용합니다. 온라인에서 처음 열면 사이트와 예식장 데이터가 캐시됩니다. 지도 배경과 식장 사진은 외부 서비스에서 제공되므로 인터넷 연결이 필요합니다.

## 예식장 데이터

[data/venues.json](data/venues.json)의 `venues` 배열에 항목을 추가하세요. 최상단의 `version`은 데이터 형식 버전입니다.

| 필드 | 형식과 용도 |
| --- | --- |
| `id` | 예식장 항목마다 고유한 문자열 |
| `name`, `hall` | 예식장 이름과 홀 이름 |
| `area`, `address` | 지도 목록의 짧은 지역 표시와 도로명 주소 |
| `location.lat`, `location.lng` | 핀에 사용할 WGS84 위도와 경도 |
| `photos` | 이미지 객체 배열. 첫 번째 이미지를 목록과 상세 화면에 사용 |
| `photos[].src`, `alt`, `caption` | 프로젝트 상대 경로나 HTTPS URL, 대체 텍스트, 사진 설명 |
| `photos[].sourceUrl` | 사진 출처를 확인할 수 있는 HTTPS 링크 |
| `pricing.currency` | 현재 화면이 지원하는 통화인 `KRW` |
| `pricing.hallRental`, `mealPerGuest` | 홀 대관비와 1인 식대, 원 단위 정수 |
| `pricing.minimumGuests` | 최소 보증 인원, 정수 |
| `eventDateTime` | 시간대를 포함한 ISO 8601 예식 일시. 화면에는 한국 시간으로 표시 |
| `isExample` | 예시 비용과 일정을 표시할 때 `true` |
| `directionsUrl`, `websiteUrl` | 길찾기와 공식 웹사이트 HTTPS 링크 |
| `notes` | 상담 메모 |

견적, 보증 인원, 날짜를 아직 모르면 해당 값에 `null`을 사용하세요. 사진이 없으면 빈 배열을 사용하세요. 아만티 호텔 서울의 금액, 일정, 보증 인원은 샘플입니다.

도로명 레이어를 숨긴 OpenFreeMap 배경 지도에 예식장 핀을 표시합니다. 정적 호스팅에서는 JSON이 사이트 접속자에게 그대로 제공되므로 공유할 수 있는 정보만 넣으세요.

## 준비 체크리스트와 타임라인

[data/planner.json](data/planner.json)에 두 탭의 내용을 저장합니다.

- `todos`의 항목은 고유한 `id`, `title`, 선택 항목인 `description`으로 구성됩니다. 체크 상태를 유지하려면 기존 항목의 `id`를 그대로 사용하세요.
- `timeline`은 원하는 표시 순서대로 `period`, `title`, 선택 항목인 `description`을 입력하세요. 제공된 일정은 예식일 기준의 예시입니다.

완료한 할 일은 현재 브라우저에 저장됩니다.

## 식장 방문 예약

[data/planner.json](data/planner.json)의 `reservations`에 식장 이름(`name`)과 시간대를 포함한 ISO 8601 방문 일시(`when`)를 입력하면 예약 탭에 날짜순으로 표시됩니다.

### 예식장 평가

각 식장의 `ratings.parking`(주차), `ratings.meal`(식사), `ratings.hall`(홀)에 0~10 사이 숫자를 넣으면 상세 페이지에 별 다섯 개를 기준으로 반 별 단위로 표시합니다. `null`은 미평가로 표시합니다.

지도 구 이름의 표시 좌표는 [seoul-maps의 통계청 센서스 경계 자료](https://github.com/southkorea/seoul-maps)에서 계산한 중심점입니다.
