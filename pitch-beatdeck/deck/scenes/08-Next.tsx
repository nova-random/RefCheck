import { Scene, useScene } from 'beatdeck';
import { config } from '../deck.config';
import { Step, Top } from '../parts';

function Next_() {
  const { here, b } = useScene();
  return (
    <section className="slide s-team">
      <Top right="3 · Business case" />
      <h2>
        <Step on={here} as="span" style={{ display: 'block' }}>We are looking for three pilot employers.</Step>
        <Step on={here} delay={160} as="span" className="second">Spanish companies with 250 to 999 staff that want to check their next hires.</Step>
      </h2>
      {/* TODO: the source has placeholders only. Names, roles and photos go in deck.config.ts → team. */}
      <div className="team">
        {config.team.map((m, i) => (
          <Step key={i} on={here && b >= 1} delay={i * 140}>
            <figure>
              <div className="photo">Photo</div>
              <figcaption><p className="name">{m.name}</p><p className="role">{m.role}</p></figcaption>
            </figure>
          </Step>
        ))}
      </div>
    </section>
  );
}

/** 08 NEXT: the ask, then the team. */
export const Next = () => <Scene index={7}><Next_ /></Scene>;
