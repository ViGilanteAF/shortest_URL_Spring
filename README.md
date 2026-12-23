# Shortest URL Service — Spring Boot

NestJS 기반 단축 URL 서비스를 Spring Boot로 마이그레이션하고, Redis 캐싱과 Kafka 비동기 이벤트 처리를 적용한 백엔드 프로젝트입니다.

기능 구현에 그치지 않고 기술 선택의 근거를 고민하며, 실제 성능 측정을 통해 조회 성능과 데이터베이스 부하 개선 효과를 검증하였습니다.

## 1. Project Background

기존 NestJS 기반 단축 URL 서비스를 Java 및 Spring Boot 환경으로 마이그레이션하면서 프레임워크 전환뿐만 아니라 데이터 접근 구조와 서비스 처리 방식의 개선을 목표로 하였습니다.

## 2. Tech Stack

| Category | Technology |
|---|---|
| Language | Java 21 |
| Framework | Spring Boot 4 |
| Database | MongoDB |
| Cache | Redis |
| Message Broker | Apache Kafka |
| Infrastructure | Docker, Docker Compose |
| Build Tool | Maven |
| Performance Test | k6 |
| Monitoring | Spring Boot Actuator, Micrometer |
| Metrics Endpoint | Prometheus |

## Project Highlights

| Metric | Redis OFF | Redis ON | Improvement |
|---|---:|---:|---:|
| Average Latency | 2.647 ms | 2.066 ms | 21.9% 감소 |
| p95 Latency | 4.984 ms | 4.176 ms | 16.2% 감소 |
| MongoDB Query Counter | 6,001 | 1 | 99.98% 감소 |
| MongoDB CPU Sample Average | 5.98% | 3.79% | 36.7% 감소 |
| HTTP Error Rate | 0% | 0% | 유지 |
| Visit Count Increment | 6,000 | 6,000 | 정상 처리 |

> 동일한 단축 URL을 대상으로 100 RPS, 60초 동안 Redis ON/OFF 환경을 각각 1회 측정한 결과입니다. Redis ON은 Warm Cache 상태이며, MongoDB query 감소율은 전체 데이터베이스 작업량의 감소율을 의미하지 않습니다.

### Performance Documentation

- [성능 분석 보고서](benchmark/results/redis-mongodb-performance-report.md)
- [성능 테스트 설계 및 재현 방법](benchmark/README.md)


### Project Objectives

- Spring Boot 기반 계층형 아키텍처 설계
- Redis Cache-Aside 패턴을 활용한 반복 조회 최적화
- Kafka 기반 방문 수 집계 비동기 처리
- Docker Compose 기반 개발 환경 구성
- k6 기반 성능 측정 및 개선 효과 검증

### Original Project

[NestJS Shortest URL Service](https://github.com/ViGilanteAF/shortest_URL)

### Integration Test Flow
<div>
  <img src="https://github.com/user-attachments/assets/b03756f5-fef9-4e8b-8e87-935f417aca85">
</div>

## 3. System Architecture

Spring Boot 애플리케이션을 중심으로 원본 URL 조회와 방문 수 집계의 책임을 분리하였습니다.

- Controller: HTTP 요청 및 응답 처리
- Service: 비즈니스 로직 처리
- Repository: MongoDB 데이터 접근
- Cache: Redis 기반 원본 URL 조회 및 저장
- Kafka Producer: 방문 수 증가 이벤트 발행
- Kafka Consumer: MongoDB 방문 수 업데이트

원본 URL 조회는 Redis를 우선 사용하며, Cache Miss 발생 시 MongoDB에서 조회한 데이터를 Redis에 재적재합니다.

방문 수 집계는 Kafka를 통해 비동기로 처리합니다.

## 4. Key Features

- 7자리 단축 URL Key 생성
- HTTP 302 기반 원본 URL 리다이렉트
- 페이지네이션 기반 단축 URL 목록 조회
- Redis Cache-Aside 및 TTL 기반 캐시 관리
- Kafka 기반 방문 수 비동기 집계
- Spring Profile 기반 캐싱 ON/OFF 제어
- Actuator 기반 애플리케이션 상태 확인

## 5. Technical Challenges

### 5.1 Redis Cache-Aside를 활용한 조회 최적화

**Problem**

단축 URL 서비스에서는 동일한 URL Key에 대한 반복적인 조회가 발생할 수 있습니다.

모든 리다이렉트 요청에서 MongoDB를 직접 조회하는 방식은 요청 증가에 따라 데이터베이스의 조회 부하를 증가시킬 수 있습니다.

**Solution**

Redis Cache-Aside 패턴을 적용하여 반복적인 원본 URL 조회를 캐시에서 처리하도록 구성하였습니다.

- Cache Hit: Redis에서 원본 URL 반환
- Cache Miss: MongoDB 조회 후 Redis에 재적재
- TTL: 캐시 데이터 유효 기간 관리
- Spring Profile: 캐싱 활성화 여부 제어

**Result**

동일한 100 RPS 부하 조건에서 다음과 같은 개선 효과를 확인하였습니다.

- 평균 응답 시간 21.9% 감소
- p95 응답 시간 16.2% 감소
- MongoDB query 카운터 6,001회에서 1회로 감소
- 측정 구간 Redis Cache Hit Ratio 100%
- HTTP 요청 실패율 0% 유지

[상세 성능 분석 및 측정 한계](benchmark/results/redis-mongodb-performance-report.md)

### 5.2 Kafka 기반 방문 수 비동기 처리

**Problem**

원본 URL 조회와 방문 수 저장을 동기적으로 처리할 경우 방문 수 갱신 작업이 리다이렉트 요청 처리에 영향을 줄 수 있습니다.

**Solution**

Kafka를 활용하여 리다이렉트 요청과 방문 수 집계의 책임을 분리하였습니다.

- Producer를 통한 방문 수 증가 이벤트 발행
- Consumer를 통한 MongoDB 방문 수 업데이트
- 원본 URL 조회와 방문 수 저장 로직 분리

**Verification**

Redis ON/OFF 환경에서 각각 6,000건의 리다이렉트 요청을 처리하였으며, 두 환경 모두 MongoDB의 최종 방문 수가 6,000건 증가한 것을 확인하였습니다.

Kafka 자체의 성능 개선 효과는 별도로 측정하지 않았습니다.

### 5.3 성능 검증 환경 구성

기술 적용 효과를 정량적으로 검증하기 위해 동일한 애플리케이션 빌드에서 캐싱 활성화 여부만 변경할 수 있도록 구성하였습니다.

- Spring Profile 기반 실험 환경 분리
- k6 Constant Arrival Rate 기반 부하 생성
- Redis 및 MongoDB 누적 카운터 수집
- Docker 컨테이너 CPU 사용량 수집
- HTTP 요청 성공 여부 및 방문 수 검증
- 원본 측정 데이터 및 분석 결과 보관

## 6. API Specification

| Method | Endpoint | Description |
|---|---|---|
| POST | /shortest-urls | 단축 URL 생성 |
| GET | /shortest-urls/{shortestUrlKey} | 원본 URL 리다이렉트 |
| GET | /shortest-urls?pageNumber=1&pageSize=10 | 단축 URL 목록 조회 |
| GET | /actuator/health | 애플리케이션 상태 확인 |
| GET | /actuator/prometheus | 애플리케이션 메트릭 조회 |

## 7. Getting Started

### Requirements

- Java 21
- Maven
- Docker
- Docker Compose
- k6 (성능 테스트 실행 시)

### Start Infrastructure

`docker compose up -d`

### Run Application

`mvn spring-boot:run`

### Health Check

`curl http://localhost:8080/actuator/health`

### Performance Test

성능 테스트 실행 방법은 [Benchmark Documentation](benchmark/README.md)을 참고해 주세요.

## 8. Trade-offs & Limitations

Redis를 적용하여 원본 URL 조회 부하를 줄였지만, 캐시 인프라 관리 비용과 데이터 일관성, TTL 설정 및 장애 대응에 대한 고려가 필요합니다.

현재 실험은 단일 URL Key, Warm Cache, 모드별 단일 실행을 기준으로 진행하였습니다. 따라서 측정 결과를 일반적인 운영 환경의 성능이나 최대 처리량 개선으로 일반화할 수 없습니다.

또한 원본 URL 조회는 감소했지만 방문 수 갱신 작업은 유지되므로 높은 부하에서는 Kafka 소비 지연 및 MongoDB 쓰기 처리량이 별도의 병목이 될 수 있습니다.

자세한 분석은 [Performance Report](benchmark/results/redis-mongodb-performance-report.md)를 참고해 주세요.

## Migrated Features

- `POST /shortest-urls`: 원본 URL을 받아 7자리 단축 키 생성
- `GET /shortest-urls/{shortestUrlKey}`: 원본 URL로 리다이렉트
- `GET /shortest-urls?pageNumber=1&pageSize=10`: 단축 URL 목록 조회
- MongoDB `shortest_urls`, `counts` 컬렉션 사용
- Redis cache miss 시 MongoDB fallback 후 cache 재적재
- Kafka `increaseVisitCountByKey` 토픽으로 조회수 증가 비동기 처리


## Local Run

```bash
docker compose up -d
mvn spring-boot:run
```



