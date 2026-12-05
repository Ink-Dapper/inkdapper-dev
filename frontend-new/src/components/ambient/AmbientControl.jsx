import { useAmbient, PHASE_META, WX_LABEL } from '../../context/AmbientContext';
import { PHASE_ICON, WX_ICON } from './ambientIcons';

const PHASES = [
  ['dawn', 'Dawn'], ['morning', 'Morning'], ['noon', 'Noon'], ['evening', 'Evening'], ['night', 'Night'],
];
const WEATHERS = [
  ['clear', 'Clear'], ['clouds', 'Clouds'], ['rain', 'Rain'], ['mist', 'Mist'],
];

/** "Store ambience" control card — lives on the Profile page. */
export default function AmbientControl() {
  const amb = useAmbient();
  if (!amb) return null;
  const { phase, weather, season, auto, setPhase, setWeather, setAuto } = amb;
  const meta = PHASE_META[phase] || PHASE_META.evening;
  const PhaseIcon = PHASE_ICON[meta.icon] || PHASE_ICON[phase] || PHASE_ICON.evening;

  return (
    <div className="ambcard">
      <p className="ambp-lab" style={{ marginBottom: 11 }}>Store ambience</p>
      <div className="ambcard-h">
        <span className={`ambcard-ic${meta.spin ? ' spin' : ''}`}><PhaseIcon /></span>
        <div className="ambcard-t">
          <b>{meta.hi}</b>
          <i>{auto ? 'Auto' : 'Custom'} · {meta.sub} · {season}{WX_LABEL[weather] ? ` · ${WX_LABEL[weather]}` : ''}</i>
        </div>
      </div>
      <p className="ambnote" style={{ margin: '0 2px 15px' }}>
        The storefront hero adapts to the time of day, season &amp; weather. Keep it automatic, or pick a vibe.
      </p>
      <label className="ambauto" style={{ marginBottom: 15 }}>
        <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
        Auto · follow time, season &amp; weather
      </label>

      <p className="ambp-lab">Time of day</p>
      <div className={`ambp-row${auto ? ' locked' : ''}`}>
        {PHASES.map(([key, label]) => {
          const Icon = PHASE_ICON[key];
          return (
            <button key={key} className={key === phase ? 'sel' : ''} onClick={() => setPhase(key)} type="button">
              <Icon />{label}
            </button>
          );
        })}
      </div>

      <p className="ambp-lab">Weather</p>
      <div className={`ambp-row${auto ? ' locked' : ''}`}>
        {WEATHERS.map(([key, label]) => {
          const Icon = WX_ICON[key];
          return (
            <button key={key} className={key === weather ? 'sel' : ''} onClick={() => setWeather(key)} type="button">
              <Icon />{label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
