// stores/ui.ts
import { defineStore } from 'pinia'



// 1. 버튼 하나의 데이터 구조를 interface로 정의합니다.
export interface HeaderButton {
  id: string;
  label: string;
  icon?: string;
  type: 'tool' | 'action';   // ← 구분 추가
}



const toolButton: HeaderButton[] = [
  { id: 'ruler',        label: '측정',        icon: '📏',      type: 'tool'  },
  { id: 'zoom',         label: '돋보기',      icon: '🔍',      type: 'tool' },
  { id: 'pan',          label: '이동',        icon: '✥',      type: 'tool' }, // 십자가 화살표 특수문자
  { id: 'mode-3d',      label: '3D 전환',     icon: '🧊',      type: 'tool' },
  { id: 'window-level', label: '밝기/대비',   icon: '☀️',      type: 'tool' },
  { id: 'capture',      label: '캡처',        icon: '📷',      type: 'tool' },
  { id: 'roi-box',      label: '관심영역',    icon: '⊞',      type: 'tool' }, // 사각형 안 십자가 특수문자
  { id: 'crosshairs',   label: '십자선',      icon: '➕',      type: 'tool' },
  { id: 'reset',        label: '초기화',      icon: '↺',      type: 'action'},
]


// 2. 스토어의 state 전체 구조를 interface로 정의합니다.
export type MouseTool = 'pan' | 'zoom' | 'window-level' | 'ruler' |  'none'

interface UiState {
  isHeaderButtonTrayVisible: boolean;
  headerButtons: HeaderButton[];
  activeTool: MouseTool;
  resetTick: number;              // 🔸 리셋 신호 카운터
}

export const useUiStore = defineStore('ui', {
  state: (): UiState => ({
    isHeaderButtonTrayVisible: false,
    headerButtons: [],
    activeTool: 'none',
    resetTick: 0,                 // 🔸 초기값
  }),
  actions: {
    setActiveTool(tool: MouseTool) {
      this.activeTool = tool;
    },
    showHeaderButtonTray() {
      this.headerButtons = toolButton;    // reset 포함
      this.isHeaderButtonTrayVisible = true;
      if (this.activeTool === 'none') this.activeTool = 'pan';
    },
    hideHeaderButtonTray() {
      this.isHeaderButtonTrayVisible = false;
      this.headerButtons = [];
      this.activeTool = 'none';
    },
    triggerReset() { this.resetTick++; }, // 🔸 리셋 신호 발행
  },
});