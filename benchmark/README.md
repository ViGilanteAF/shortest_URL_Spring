# Redis Cache Performance Benchmark

## 1. Objective

Redis Cache-Aside 패턴이 단축 URL 리다이렉트 API의 응답 시간과 MongoDB 조회 부하에 미치는 영향을 검증합니다.

### Hypothesis
동일한 원본 URL에 대한 반복적인 조회를 Redis에서 처리하면 MongoDB 접근 횟수와 API 응답 시간을 줄일 수 있습니다.

## 2. Experiment Design

동일한 Spring Boot 애플리케이션 빌드에서 Spring Profile을 통해 Redis 캐싱 활성화 여부를 변경하여 비교하였습니다.

| Configuration | Value |
|---|---|
| Load Generator | k6 |
| Executor | constant-arrival-rate |
| Request Rate | 100 RPS |
| Duration | 60 seconds |
| Total Requests | 6,000 per mode |
| Warm-up | 50 requests per mode |
| Target | Identical Shortest URL Key |
| Cache State | Warm Cache |
| Test Runs | 1 per mode |
| Environment | Isolated Local Environment |

Kafka 방문 수 집계 로직은 두 실험 환경에서 동일하게 유지하였습니다.

## 3. Test Scenarios

### Scenario A — Redis OFF

- MongoDB에서 원본 URL 직접 조회
- Redis 조회 및 저장 생략
- Kafka 방문 수 증가 이벤트 발행
- HTTP 302 응답 반환

### Scenario B — Redis ON

- Redis에서 원본 URL 조회
- Cache Miss 발생 시 MongoDB 조회 및 Redis 재적재
- Kafka 방문 수 증가 이벤트 발행
- HTTP 302 응답 반환

## 4. Metrics

| Category | Metrics | Source |
|---|---|---|
| Latency | Average, p95, p99 | k6 |
| Throughput | HTTP Requests, RPS | k6 |
| Reliability | Error Rate, Dropped Iterations | k6 |
| Cache | GET, Hits, Misses | Redis |
| Database | Query, Update Counter | MongoDB |
| Resources | CPU Samples | Docker |
| Data Consistency | Visit Count Increment | MongoDB |

누적 카운터는 측정 전후의 차이를 계산하여 비교합니다.

## 5. Results Summary

| Metric | Redis OFF | Redis ON |
|---|---:|---:|
| Average Latency | 2.647 ms | 2.066 ms |
| p95 Latency | 4.984 ms | 4.176 ms |
| MongoDB Query Counter | 6,001 | 1 |
| MongoDB Update Counter | 6,000 | 6,000 |
| Redis Cache Hits | 0 | 6,000 |
| Redis Cache Misses | 0 | 0 |
| MongoDB CPU Sample Average | 5.98% | 3.79% |
| Redis CPU Sample Average | 0.16% | 0.75% |
| HTTP Errors | 0 | 0 |
| Dropped Iterations | 0 | 0 |
| Visit Count Increment | 6,000 | 6,000 |

평균 응답 시간은 약 21.9%, p95 응답 시간은 약 16.2% 감소하였습니다.

MongoDB query 카운터는 약 99.98% 감소하였으나, 방문 수 갱신에 사용되는 update 카운터는 동일하게 유지되었습니다.

상세한 결과 해석은 [Performance Report](results/redis-mongodb-performance-report.md)를 참고해 주세요.

## 6. Reproduction Guide

### Step 1. Start Infrastructure

`docker compose up -d`

### Step 2. Run Application

Redis OFF:

`mvn clean spring-boot:run -Dspring-boot.run.profiles=cache-off`

Redis ON:

`mvn clean spring-boot:run -Dspring-boot.run.profiles=cache-on`

각 Profile 전환 시 기존 애플리케이션을 종료한 후 다시 실행합니다.

### Step 3. Prepare Test Data

- 테스트용 단축 URL 생성
- 동일한 URL Key 사용
- 각 모드별 50회 워밍업
- Redis ON 환경의 캐시 적재 여부 확인
- 측정 구간에 캐시가 만료되지 않도록 TTL 확인

### Step 4. Collect Baseline Metrics

부하 테스트 실행 전 다음 지표를 수집합니다.

- Redis INFO stats
- Redis INFO commandstats
- MongoDB serverStatus.opcounters
- MongoDB Visit Count

### Step 5. Execute Load Test

프로젝트 루트 디렉터리에서 실행합니다.

`k6 run -e SHORT_KEY=YOUR_KEY -e RATE=100 -e DURATION=60s benchmark/redirect-test.js`

JSON 결과 저장 시 --summary-export 옵션을 사용합니다.

### Step 6. Collect Result Metrics

부하 테스트 중 Docker 컨테이너 CPU 사용량을 수집합니다.

테스트 종료 후 Kafka 방문 수 집계 완료 여부를 확인하고 Redis, MongoDB 및 방문 수 지표를 다시 수집합니다.

측정 전후의 차이를 계산하여 Redis ON/OFF 결과를 비교합니다.

## 7. Evidence

- [Redis 및 MongoDB 성능 분석 보고서](results/redis-mongodb-performance-report.md)
- [성능 비교 그래프 및 원본 측정 데이터](results/redis-mongodb-metrics-comparison.zip)

첨부된 ZIP 파일에는 성능 비교 그래프와 원본 측정 데이터가 포함되어 있습니다.

## 8. Limitations

본 실험은 단일 URL Key에 대한 Warm Cache 환경의 단일 실행 결과입니다.

실험 결과는 해당 측정 조건에서의 캐싱 효과를 보여주며, 일반적인 운영 환경의 성능이나 최대 처리량 개선을 의미하지 않습니다.

측정 조건, MongoDB 카운터의 범위, CPU 샘플의 해석 및 추가 검증 가능성은 상세 성능 분석 보고서에 기술하였습니다.