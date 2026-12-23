import { useState } from 'react';

/** 端末に保存するオン・オフ設定（初期値はオン）。保存できない環境でもその場では効く */
export function useStoredFlag(key: string): [boolean, () => void] {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(key) !== 'off';
    } catch {
      return true;
    }
  });
  const toggle = () => {
    setOn(!on);
    try {
      localStorage.setItem(key, on ? 'off' : 'on');
    } catch {
      // 保存できなくても、このページを開いている間は有効
    }
  };
  return [on, toggle];
}
