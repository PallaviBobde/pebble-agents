import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Keeps a growing list scrolled to its end, until the reader scrolls away.
 * `version` changes whenever the list grows; "" means there is nothing to follow.
 */
export function useFollowScroll(version: string) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const [away, setAway] = useState(false);

  const toEnd = useCallback(
    () => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "instant" }),
    [],
  );
  useEffect(() => {
    if (following.current && version) toEnd();
  }, [version, toEnd]);

  /** Follow again from the next change on. */
  const follow = useCallback(() => {
    following.current = true;
    setAway(false);
  }, []);
  /** Stay put while older items are added above. */
  const release = useCallback(() => {
    following.current = false;
  }, []);
  const onScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const isAway = el.scrollHeight - el.scrollTop - el.clientHeight > 100;
    following.current = !isAway;
    setAway(isAway);
  }, []);

  return { scrollRef, away, onScroll, follow, release, toEnd };
}
