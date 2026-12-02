export interface UserAsset {
  fileName: string;
  width: number;
  height: number;
  source: CanvasImageSource;
  url: string;
}

export interface DecodedFrames {
  frames: { source: CanvasImageSource; width: number; height: number }[];
  delays: number[];
  loop: number | null;
}

export type AssetSlot = "left" | "right" | "bottom" | "plate";
