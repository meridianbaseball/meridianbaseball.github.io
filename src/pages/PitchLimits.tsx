import { PitchLimits, PitchRuleList } from '../components/PitchLimits';
import { navigate } from '../components/common';
import { boiseDate } from '../lib/bullpen';
import { periodOn } from '../lib/pitchRules';

export function PitchLimitsPage() {
  return (
    <div>
      <header className="page-head">
        <button className="btn ghost" onClick={() => navigate('/more')}>More</button>
        <h1>Pitch limits</h1>
      </header>
      <PitchLimits start={periodOn(boiseDate())} />
      <PitchRuleList />
    </div>
  );
}
