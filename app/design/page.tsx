import type { Metadata } from "next";
import Link from "next/link";
import DesignYourShirt from "./DesignYourShirt";

export const metadata: Metadata = {
  title: "Design Your Own Shirt | Spartaneo",
  description:
    "Drop a picture in, see it on Bigfoot instantly, tweak it, and send it to print.",
};

export default function DesignPage() {
  return (
    <main className="dys-page">
      <style>{`
        .dys-page { min-height: 100vh; padding: 34px clamp(18px,4vw,56px) 72px; color: #f6eddc; }
        .dys-wrap { max-width: 1280px; margin: 0 auto; }
        .dys-topnav { display: flex; gap: 20px; flex-wrap: wrap; font-size: 12px; font-weight: 900; letter-spacing: .1em; }
        .dys-topnav a { color: #b4a894; }
        .dys-topnav a:hover { color: #f6eddc; }
        .dys-kicker { margin: 34px 0 10px; color: #ef8b22; font-size: 12px; font-weight: 900; letter-spacing: .19em; text-transform: uppercase; }
        .dys-page h1 { margin: 0; font-family: Impact, Haettenschweiler, "Arial Narrow Bold", sans-serif; font-weight: 900; font-size: clamp(52px,8vw,104px); line-height: .88; letter-spacing: .01em; text-transform: uppercase; }
        .dys-page h1 span { color: #f1963a; }
        .dys-lede { max-width: 720px; color: #c7bda9; font-size: clamp(16px,2vw,20px); line-height: 1.55; margin: 18px 0 34px; }
      `}</style>
      <div className="dys-wrap">
        <nav className="dys-topnav">
          <Link href="/">← SPARTANEO HOME</Link>
          <Link href="/#shirts">ALL SHIRTS</Link>
        </nav>
        <p className="dys-kicker">The Bigfoot Fitting Room · OGB / 002</p>
        <h1>
          Design your
          <br />
          <span>own shirt</span>
        </h1>
        <p className="dys-lede">
          Picture goes in, shirt shows up instantly. Drag it around on Bigfoot,
          fade it, size it, spin it — then send it to print.
        </p>
        <DesignYourShirt />
      </div>
    </main>
  );
}
