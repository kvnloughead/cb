export type ShortcutId =
  | 'selectItem1'
  | 'selectItem2'
  | 'selectItem3'
  | 'selectItem4'
  | 'selectItem5'
  | 'selectItem6'
  | 'selectItem7'
  | 'selectItem8'
  | 'selectItem9'
  | 'previousPage'
  | 'nextPage'
  | 'focusSearch';
export type UserSettingsShortcuts = Partial<Record<ShortcutId, string>>;

export const DEFAULT_SHORTCUTS: Record<ShortcutId, string> = {
  selectItem1: 'CommandOrControl+1',
  selectItem2: 'CommandOrControl+2',
  selectItem3: 'CommandOrControl+3',
  selectItem4: 'CommandOrControl+4',
  selectItem5: 'CommandOrControl+5',
  selectItem6: 'CommandOrControl+6',
  selectItem7: 'CommandOrControl+7',
  selectItem8: 'CommandOrControl+8',
  selectItem9: 'CommandOrControl+9',
  previousPage: 'CommandOrControl+ArrowLeft',
  nextPage: 'CommandOrControl+ArrowRight',
  focusSearch: 'CommandOrControl+f',
};
