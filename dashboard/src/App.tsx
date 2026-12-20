import { useEffect, useState } from "react";
import { ClaimPage } from "./ClaimPage";
import { Queue } from "./Queue";

function useHash(): string {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const onChange = () => {
      setHash(window.location.hash);
    };
    window.addEventListener("hashchange", onChange);
    return () => {
      window.removeEventListener("hashchange", onChange);
    };
  }, []);
  return hash;
}

function Page({ hash }: Readonly<{ hash: string }>) {
  const claimId = /^#\/claims\/([\w-]+)$/.exec(hash)?.[1];
  if (claimId) return <ClaimPage key={claimId} claimId={claimId} />;
  return <Queue />;
}

export function App() {
  const hash = useHash();
  return (
    <>
      <header className="top">
        <a className="wordmark" href="#/">
          UnderCover
        </a>
        <span className="tagline">Claims, worked with care</span>
        <nav aria-label="Main">
          <a
            href="#/"
            aria-current={hash.startsWith("#/claims") ? undefined : "page"}
          >
            Queue
          </a>
        </nav>
      </header>
      <main>
        <Page hash={hash} />
      </main>
    </>
  );
}
