import { create } from 'zustand';

interface CustomCoverState {
  uploaded: { url: string; name: string } | null;
  upload: (file: File) => void;
  reset: () => void;
}

export const useCustomCover = create<CustomCoverState>((set, get) => ({
  uploaded: null,
  upload: file => {
    const previous = get().uploaded;
    set({ uploaded: { url: URL.createObjectURL(file), name: file.name } });
    if (previous) {
      URL.revokeObjectURL(previous.url);
    }
  },
  reset: () => {
    const previous = get().uploaded;
    set({ uploaded: null });
    if (previous) {
      URL.revokeObjectURL(previous.url);
    }
  },
}));
