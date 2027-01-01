"use client";

import { useEffect, useState } from "react";

const TYPE_MS = 130;
const DELETE_MS = 70;
const HOLD_MS = 1500;
const GAP_MS = 350;

// 대괄호 안의 업종 이름을 한 글자씩 지웠다 다시 쓰는 머리글.
// 모션을 줄이도록 설정한 사람에게는 첫 단어만 고정해서 보여 준다.
export default function TypingWord({ words }: { words: string[] }) {
  const [index, setIndex] = useState(0);
  const [length, setLength] = useState(words[0].length);
  const [deleting, setDeleting] = useState(false);
  const [still, setStill] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setStill(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (still) return;
    const word = words[index];
    let delay = TYPE_MS;
    let next: () => void;
    if (!deleting && length === word.length) {
      delay = HOLD_MS;
      next = () => setDeleting(true);
    } else if (deleting && length === 0) {
      delay = GAP_MS;
      next = () => {
        setDeleting(false);
        setIndex((index + 1) % words.length);
      };
    } else if (deleting) {
      delay = DELETE_MS;
      next = () => setLength(length - 1);
    } else {
      next = () => setLength(length + 1);
    }
    const timer = window.setTimeout(next, delay);
    return () => window.clearTimeout(timer);
  }, [index, length, deleting, still, words]);

  return (
    <span aria-hidden="true" className="whitespace-nowrap">
      <span className="font-light text-muted">[</span>
      <span className="mx-[0.14em]">{words[index].slice(0, length)}</span>
      <span className="typing-caret" />
      <span className="font-light text-muted">]</span>
    </span>
  );
}
