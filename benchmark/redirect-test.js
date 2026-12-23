import http from 'k6/http';
import { check } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
const SHORT_KEY = __ENV.SHORT_KEY;
const RATE = Number(__ENV.RATE || 100)
const DURATION = __ENV.DURATION || '60s'

if(!SHORT_KEY) {
  throw new Error('SHORT_KEY is required')
}

export const options = {
  scenarios: {
    redirect_test: {
      executor: 'constant-arrival-rate', // 일정한 요청 발생률 유지
      rate: RATE, //초당 100회
      timeUnit: '1s',
      duration: DURATION, //60초동안 테스트
      preAllocatedVUs: 50, //초기 50명
      maxVUs: 200, //최대 200명
    },
  },

  thresholds: {
    http_req_duration: ['p(95)<200'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
    dropped_iterations: ['count==0'], //자원부족으로 못하면 다시
  },

  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};

export default function () {
  const response = http.get(`${BASE_URL}/shortest-urls/${SHORT_KEY}`, {
    redirects: 0,
  });

  check(response, {
    'status is 302': (r) => r.status === 302,
    'locations header exists': (r) => !!r.headers['Location'],
  });
}

