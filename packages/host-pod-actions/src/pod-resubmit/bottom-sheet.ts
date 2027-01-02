/** A dialog standing at the foot of the screen, full width on a phone: the fast mode's sheet. */
export const bottomSheetSx = {
  '& .MuiDialog-container': { alignItems: 'flex-end' },
  '& .MuiDialog-paper': { m: 0, width: '100%', maxHeight: '88dvh', borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
} as const;
