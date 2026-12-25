// 맵마다 배경 음악 (v0.148 사용자 요청 "맵마다 음악 넣기"). 맵을 바꾸면 페이지를 새로 불러오니, 처음 불러올 때 맵에 맞는 곡 하나만 받음.
// 사막 협곡은 사용자가 준 "Sunstruck Drive" 그대로. 나머지는 일레븐랩스 음악(eleven_music_v2_5)으로 만든 60초 곡을 끝과 처음이 이어지게 다듬음 (tools/audio-bgm.py)
export const MAP_MUSIC = {
  desert: 'audio/sunstruck-drive.mp3',
  coast: 'audio/bgm/coast.mp3',
  circuit: 'audio/bgm/circuit.mp3', // (사용자 "서킷 다시 만들어 너무 빨라": 140 → 105 BPM으로 다시 만듦)
  winter: 'audio/bgm/winter.mp3',
  city: 'audio/bgm/city.mp3', // (프로그램으로 만든 104 BPM 신스웨이브: tools/city-bgm.py)
  block: 'audio/bgm/block.mp3', // (직접 지은 116 BPM 옛날 게임기 소리 곡: tools/block-bgm.py)
};
export const DEFAULT_MUSIC = MAP_MUSIC.desert;
export function musicFor(mapId) { return MAP_MUSIC[mapId] || DEFAULT_MUSIC; }
