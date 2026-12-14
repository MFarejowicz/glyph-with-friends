"use client";

import classNames from "classnames";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import GlyphImage from "@/app/common/glyph-tile";
import HowToPlay from "@/app/common/how-to-play";
import { GLYPHS } from "@/app/data/glyphs";
import { UserProvider, useUser } from "@/app/contexts";
import { roboto_mono } from "@/app/fonts";
import { usePlayerName } from "@/app/hooks";
import {
  cleanupStaleRooms,
  CODE_LENGTH,
  createRoom,
  normalizeCode,
  roomExists,
} from "@/app/utils";

import styles from "./landing.module.css";

// three different tiles from the board (colors included) for the header, new on every visit
function pickLogoGlyphs() {
  const picked = new Set<number>();
  while (picked.size < 3) picked.add(Math.floor(Math.random() * GLYPHS.length));
  return [...picked].map((i) => GLYPHS[i]);
}

const MAX_NAME_LENGTH = 16;

function Landing() {
  const [logoGlyphs] = useState(pickLogoGlyphs);
  const { user } = useUser();
  const router = useRouter();

  const [name, setName] = usePlayerName();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const cleanedName = name.trim();

  // sweep out abandoned rooms in the background; failures are harmless
  useEffect(() => {
    cleanupStaleRooms().catch((e) => console.log("Room cleanup skipped: ", e));
  }, []);

  const handleName = useCallback(
    (e: React.FormEvent<HTMLInputElement>) => {
      setName(e.currentTarget.value.slice(0, MAX_NAME_LENGTH));
      setError("");
    },
    [setName]
  );

  const handleCode = useCallback((e: React.FormEvent<HTMLInputElement>) => {
    setCode(normalizeCode(e.currentTarget.value));
    setError("");
  }, []);

  const handleHost = useCallback(async () => {
    if (!cleanedName) {
      setError("pick a name first");
      return;
    }
    setBusy(true);
    try {
      const newCode = await createRoom({ userID: user.uid, name: cleanedName });
      router.push(`/room/${newCode}`);
    } catch (e) {
      console.error(e);
      setError("couldn't create a room, try again?");
      setBusy(false);
    }
  }, [cleanedName, router, user.uid]);

  const handleJoin = useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();
      if (!cleanedName) {
        setError("pick a name first");
        return;
      }
      if (code.length !== CODE_LENGTH) {
        setError(`room codes are ${CODE_LENGTH} letters`);
        return;
      }
      setBusy(true);
      try {
        if (!(await roomExists(code))) {
          setError(`no room called ${code}`);
          setBusy(false);
          return;
        }
        router.push(`/room/${code}`);
      } catch (e) {
        console.error(e);
        setError("couldn't join, try again?");
        setBusy(false);
      }
    },
    [cleanedName, code, router]
  );

  return (
    <div className={styles.landing}>
      <div className={styles.title}>
        <div className={styles.logo} aria-hidden>
          {logoGlyphs.map((glyph) => (
            <span key={glyph.id} className={styles.logoTile}>
              <GlyphImage glyph={glyph} />
            </span>
          ))}
        </div>
        <h1 className={styles.name}>glyph with friends</h1>
        <p className="muted">guess the idea from the pictures</p>
      </div>

      <label className={styles.section}>
        <span className={styles.label}>your name</span>
        <input
          className={classNames("input", styles.bigInput)}
          autoCapitalize="none"
          autoComplete="off"
          data-1p-ignore
          data-lpignore="true"
          data-bwignore
          data-form-type="other"
          autoCorrect="off"
          spellCheck="false"
          placeholder="nickname"
          value={name}
          onChange={handleName}
        />
      </label>

      {/* the name is for everyone, so it sits apart from hosting and joining */}
      <hr className="rule" />

      <div className={styles.section}>
        <button
          className={classNames("button", "button-primary", styles.actionButton)}
          disabled={busy}
          onClick={handleHost}
        >
          host a game
        </button>
      </div>

      <div className={styles.divider}>or</div>

      <form className={styles.section} onSubmit={handleJoin}>
        <div className={styles.row}>
          <input
            className={classNames("input", styles.codeInput, roboto_mono.className)}
            aria-label="room code"
            autoCapitalize="characters"
            autoComplete="off"
            data-1p-ignore
            data-lpignore="true"
            data-bwignore
            data-form-type="other"
            autoCorrect="off"
            spellCheck="false"
            placeholder="ABCD"
            value={code}
            onChange={handleCode}
          />
          <button className={classNames("button", styles.actionButton)} disabled={busy} type="submit">
            join
          </button>
        </div>
        <p className={styles.error}>{error}</p>
      </form>

      <hr className="rule" />

      <HowToPlay />

    </div>
  );
}

export default function Home() {
  return (
    <UserProvider loadingFallback={null}>
      <Landing />
    </UserProvider>
  );
}
