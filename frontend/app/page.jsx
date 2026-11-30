import Link from "next/link";
import { discord, publicPath } from "../lib/site";

const layers = [[37, 62], [25, 50, 75], [35, 65], [50]];

function Network() {
  const nodes = layers.map((layer, index) =>
    layer.map((y) => ({ x: 15 + index * 23, y }))
  );
  return (
    <div className="network" aria-hidden="true">
      {nodes.slice(0, -1).flatMap((layer, i) =>
        layer.flatMap((start) => nodes[i + 1].map((end) => {
          const dx = end.x - start.x;
          const dy = end.y - start.y;
          return <i className="edge" key={`${start.x}-${start.y}-${end.y}`} style={{
            left: `${start.x}%`, top: `${start.y}%`, width: `${Math.hypot(dx, dy)}%`,
            transform: `rotate(${Math.atan2(dy, dx)}rad)`,
          }} />;
        }))
      )}
      {nodes.flat().map(({ x, y }) => (
        <i className={x === 84 ? "node output" : "node"} key={`${x}-${y}`} style={{ left: `${x}%`, top: `${y}%` }} />
      ))}
    </div>
  );
}

export default function Home() {
  return (
    <>
      <section className="shell hero">
        <div className="hero-copy">
          <p className="eyebrow">ACM at the University of Illinois</p>
          <h1>Learn AI.<br /><em>Build together.</em></h1>
          <p className="hero-description">We’re the Special Interest Group for Artificial Intelligence and Data Science at UIUC. Come learn machine learning and put it to work on a team project.</p>
          <div className="actions">
            <a className="button primary" href={discord} target="_blank" rel="noopener noreferrer">Join Discord</a>
            <Link className="button" href="/projects/">Explore projects</Link>
          </div>
        </div>
        <Network />
      </section>
      <section className="programs" aria-label="What we do">
        <div className="shell program-grid">
          <article>
            <p className="eyebrow">Learn</p>
            <h2>From fundamentals to transformers.</h2>
            <p>Start with linear regression and neural networks, then work your way up to convolutional neural networks and transformers. Our ML Scope materials include exercises, notebooks, and solutions.</p>
            <a className="text-link" href={publicPath("/ml_scope/")}>Explore ML Scope</a>
          </article>
          <article>
            <p className="eyebrow">Build</p>
            <h2>Make something with your team.</h2>
            <p>Every semester, 8–12 teams spend the semester developing their own projects. At the end-of-semester showcase, teams demo what they built and share how they made it.</p>
            <Link className="text-link" href="/projects/">Browse the project archive</Link>
          </article>
        </div>
      </section>
    </>
  );
}
