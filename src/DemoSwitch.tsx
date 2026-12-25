type Props = { demo: boolean; onDemo: (on: boolean) => void };

export const DemoSwitch = ({ demo, onDemo }: Props) => (
  <label className="check demo-switch">
    <input type="checkbox" checked={demo} onChange={(e) => onDemo(e.target.checked)} />
    <span>
      <strong>Mode démo</strong>
      <small>Rien ne compte dans vos progrès. Il s'arrête quand vous le décochez ou fermez l'onglet.</small>
    </span>
  </label>
);
