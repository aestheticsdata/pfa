/** Where a bar pinned over the page sits, as its computed style and box give it. */
export interface StickyBarBox {
  /** Computed `position`: only `sticky` and `fixed` bars cover the page. */
  position: string;
  /** Computed `top`, in px: where the bar is pinned once stuck. */
  top: number;
  height: number;
}
