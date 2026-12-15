// 게임 서버 주소 설정
// 비워 두면: 서버 없이 P2P (방을 먼저 만든 사람의 브라우저끼리 직접 연결)
// Render에 서버를 올렸다면 주소를 넣으세요. 예) 'wss://barricade-sniper.onrender.com'
// 그러면 GitHub Pages 링크로 들어온 사람도 그 서버로 접속합니다.
export const SERVER_URL = '';
// 게임 규칙 수치
export const RULES = {
  HP: 100,
  SHOTS: 3,            // 저격수 한 턴의 총알 수
  INTRO: 2.6,          // 턴 시작 안내
  HIDE: 6,             // 빛의 가림막이 있는 동안 숨기
  SHOOT: 30,           // 저격 제한 시간
  AFTER: 2.2,          // 마지막 발사 뒤 결과 보기
  BOLT: 1.35,          // 볼트액션 재장전
  PLANK_PEN: 0.6,      // 판자를 뚫고 맞으면 데미지 배율
  BAG_PEN: 0.45,       // 포대자루를 뚫고 맞으면 데미지 배율
  CRATE_PEN: 0.5,      // 상자를 뚫고 맞으면 데미지 배율
  DRUM_PEN: 0.4,
  BOMB_DMG: 75,        // 폭탄 드럼통 폭발 최대 데미지 (가까울수록 큼)
  BLAST_R: 3.2,        // 폭발 피해 반경 (m)
  BOMB_R: 1.9,         // 폭발로 바리케이드가 부서지는 반경 (m)       // 드럼통을 뚫고 맞으면 데미지 배율
  SPEED: { crouch: 0.9, walk: 1.4, run: 2.4 }, // 숨는 사람 이동 속도 (m/s)
  STAMINA: 2.5,        // 달릴 수 있는 시간 (초)
  STAMINA_REGEN: 0.45, // 걷거나 서 있을 때 초당 회복
  STAMINA_MIN: 0.6,    // 다 쓰면 이만큼 찰 때까지 못 달림
  JUMP: 4.6,           // 점프 속도 (m/s)
  GRAVITY: 13,
};
// 부위별 데미지
export const DAMAGE = { head: 65, torso: 34, arm: 16, leg: 21 };
export const PART_NAME = { head: '머리', torso: '몸통', arm: '팔', leg: '다리' };

// 맵 배치
export const MAP = {
  SNIPER_EYE: [0, 7.15, 45.6],   // 저격수 눈(조준경) 위치
  TOWER_Z: 46,
  HIDE_X: 13.4,                  // 숨는 구역 x 범위 (±)
  HIDE_Z0: -4.6, HIDE_Z1: -0.85, // 숨는 구역 z 범위 (바리케이드 뒤)
  HIDER_START: [0, -3],
};
export const PLAYER_STYLE = {
  A: { color: '#3fa7ff', name: '파랑' },
  B: { color: '#ff7a45', name: '주황' },
};
