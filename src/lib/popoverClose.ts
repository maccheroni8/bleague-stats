import { createContext } from "react";

/** 開く窓（FilterBar の PopoverShell）の中の部品から、その窓を閉じる。閉じたら窓を開いたボタンにフォーカスを戻す（1つ選んだら閉じる欄で使う） */
export const PopoverCloseContext = createContext<() => void>(() => {});
