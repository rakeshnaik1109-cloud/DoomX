import type { Metadata } from "next";
import { SubmitLabForm } from "@/components/SubmitLabForm";

export const metadata: Metadata = {
  title: "Register Scientist Lab & Vacancy — DoomX Academia",
  description:
    "Submit a physicist profile, research group webpage URL for continuous monitoring, or an open PhD, PostDoc, or Master position.",
};

export default function SubmitPage() {
  return (
    <>
      <section className="page-hero">
        <div className="container">
          <div className="hero-kicker">Community &amp; Faculty Portal</div>
          <h1 className="page-title">
            Submit a Lab Webpage or Academic Opening
          </h1>
          <p className="page-subtitle">
            Help keep global academia connected—register any physics professor,
            research group URL, or open PhD, PostDoc, or Master position.
          </p>
        </div>
      </section>

      <main className="main-content">
        <div className="container">
          <SubmitLabForm />
        </div>
      </main>
    </>
  );
}
