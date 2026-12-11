import fs from "fs";
import { useState } from "react";
import matter from "gray-matter";
import md from "markdown-it";
import Image from "next/image";
import Tags from "../components/Tags";

const MASK_KEY = "laion-bank-guard-v1";

function decodeBankPayload(encoded) {
  const binary = window.atob(encoded);
  const bytes = new Uint8Array(binary.length);
  const keyBytes = new TextEncoder().encode(MASK_KEY);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i) ^ keyBytes[i % keyBytes.length];
  }
  return JSON.parse(new TextDecoder("utf-8").decode(bytes));
}

export default function Donations({ title, content }) {
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleReveal() {
    if (loading || details) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/donations-data.json", { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json();
      setDetails(decodeBankPayload(data.payload));
    } catch {
      setError(
        "Bank account details could not be loaded. Please try again. / Die Bankverbindung konnte nicht geladen werden. Bitte versuchen Sie es erneut."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full flex justify-center py-5 pt-16 md:pt-5">
      <Tags title="Donations" />
      <div className="container px-5">
        <h1 className="text-8xl md:text-8xl font-bold title-flow">
          {title.toUpperCase()}
        </h1>
        <hr className="mb-5 mt-2 md:hidden" />

        <div
          className="article"
          dangerouslySetInnerHTML={{ __html: md().render(content) }}
        />

        <div
          role="alert"
          className="bg-sky border-2 border-paper my-6 p-5 shadow-lg shadow-neutral-800/20"
        >
          <p className="text-xl font-bold text-yellow-400 pb-2">
            WARNUNG VOR ANLAGEBETRUG / INVESTMENT FRAUD WARNING
          </p>
          <hr className="mb-3" />
          <p className="text-base leading-relaxed">
            Leider wird unser Vereinskonto für einen Anlagebetrug missbräuchlich
            verwendet. Wenn Sie auf unserer Vereinsseite gelandet sind, weil Sie
            Krypto-Investments tätigen möchten und in diesem Zusammenhang Geld auf
            unser Vereinskonto überweisen sollen, sind Sie betroffen. Unser Verein
            hat damit nichts zu tun! Überweisen Sie in diesem Fall kein Geld auf
            unser Konto.
          </p>
          <p className="text-base leading-relaxed mt-3">
            Unfortunately, our association&apos;s bank account is being misused in an
            investment fraud scheme. If you landed on our association&apos;s website
            because you intend to make crypto investments and were asked to transfer
            money to our bank account in that context, you are affected by this scam.
            Our association has nothing to do with this! In that case, do not transfer
            any money to our account.
          </p>
        </div>

        {!details ? (
          <div className="bg-sky border border-paper mb-5 p-5 shadow-lg shadow-neutral-800/20">
            <p className="text-base">
              As spam protection, our bank account details are only shown after
              clicking the button below.
            </p>
            <p className="text-base mt-1">
              Aus Spam-Schutzgründen wird unsere Bankverbindung erst nach einem
              Klick auf den Button angezeigt.
            </p>
            <div className="mt-4">
              <button
                type="button"
                onClick={handleReveal}
                disabled={loading}
                className="py-2 px-5 bg-paper text-sky font-bold text-lg hover:brightness-90 transition-all cursor-pointer disabled:opacity-60"
              >
                {loading
                  ? "Loading bank account details... / Wird geladen..."
                  : "Show Bank Account Details / Bankverbindung anzeigen"}
              </button>
            </div>
            {error && (
              <p className="mt-3 text-yellow-400 font-bold" role="status">
                {error}
              </p>
            )}
          </div>
        ) : (
          <div id="bank-details-section">
            <ul className="tracking-wide mt-4 text-xl break-words">
              <li>
                <b>Recipient:</b> {details.name}
              </li>
              <li>
                <b>IBAN:</b>{" "}
                <span className="break-all">{details.iban}</span>
              </li>
              <li>
                <b>BIC:</b> {details.bic}
              </li>
              <li>
                <b>Bank:</b> {details.bank}
              </li>
            </ul>
            <div className="mt-6 w-full max-w-[320px] bg-white p-4">
              {/* Enlarge the 160px QR at (289, 267) in the original 734x437 image. */}
              <div
                role="img"
                aria-label="Enlarged bank transfer QR code for LAION e.V. donations"
                className="aspect-square w-full"
                style={{
                  backgroundImage: `url(${details.qrImage})`,
                  backgroundSize: "458.75% auto",
                  backgroundPosition: "50.348432% 96.389892%",
                  backgroundRepeat: "no-repeat",
                  imageRendering: "pixelated",
                }}
              />
            </div>
            <p className="mt-3">
              Scan the QR code in your banking app and enter your donation amount.
              You can also enter the account details above manually.
            </p>
            <figure className="mt-6 max-w-[734px]">
              <a
                href={details.qrImage}
                aria-label="Open the full-size donation QR image"
              >
                <Image
                  src={details.qrImage}
                  alt="LAION e.V. GLS donations account details and bank transfer QR code"
                  width={734}
                  height={437}
                  layout="responsive"
                  unoptimized
                />
              </a>
              <figcaption className="mt-3">
                <a href={details.qrImage}>Open the full-size donation QR image</a>.
              </figcaption>
            </figure>
          </div>
        )}
      </div>
    </div>
  );
}

export async function getStaticProps() {
  const fileName = fs.readFileSync(`content/donations.md`, "utf-8");
  const { data: frontmatter, content } = matter(fileName);
  return {
    props: {
      title: frontmatter.title || "Donations",
      content,
    },
  };
}
