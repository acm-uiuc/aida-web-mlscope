import Link from "next/link";
import { discord, instagram, publicPath } from "../lib/site";
import "./globals.css";

export const metadata = {
  title: { default: "SIGAIDA · Illinois", template: "%s · SIGAIDA" },
  description: "The Special Interest Group for Artificial Intelligence and Data Science at the University of Illinois Urbana-Champaign.",
  icons: { icon: publicPath("/ml_scope/aida-logo.jpeg") },
};

export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#content">Skip to content</a>
        <header className="site-header">
          <div className="shell header-row">
            <Link className="brand" href="/">
              <img src={publicPath("/ml_scope/aida-logo.jpeg")} alt="" width="32" height="32" />
              SIGAIDA<span>.</span>
            </Link>
            <nav aria-label="Main navigation">
              <Link href="/projects/">Projects</Link>
              <a href={publicPath("/ml_scope/")}>ML Scope</a>
              <a className="nav-join" href={discord} target="_blank" rel="noopener noreferrer">Join Discord</a>
            </nav>
          </div>
        </header>
        <main id="content">{children}</main>
        <footer className="site-footer">
          <div className="shell footer-row">
            <div>
              <Link className="brand" href="/">SIGAIDA<span>.</span></Link>
              <p>A special interest group of <a href="https://www.acm.illinois.edu/">ACM at Illinois</a>.</p>
            </div>
            <div className="footer-links">
              <a href={discord} target="_blank" rel="noopener noreferrer">Discord</a>
              <a href={instagram || "https://instagram.com/acm.uiuc"}>{instagram ? "Instagram" : "ACM Instagram"}</a>
              <a href="mailto:sigaida-adm@acm.illinois.edu">Email</a>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
