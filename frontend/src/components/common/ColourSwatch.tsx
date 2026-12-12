import React, { useState } from 'react';
import { useAccountColours } from '../../hooks/useAccountColours';

type Props = {
  accountId: string;
};

const DEFAULT_COLOUR = '#cccccc';

const ColourSwatch: React.FC<Props> = ({ accountId }) => {
  const { getColour, setColour, resetColour } = useAccountColours();
  const [colour, setColourState] = useState<string | undefined>(() => getColour(accountId));

  const handleChange = (value: string) => {
    setColour(accountId, value);
    setColourState(value);
  };

  const handleReset = () => {
    resetColour(accountId);
    setColourState(undefined);
  };

  return (
    <span className="colour-swatch">
      <input
        type="color"
        value={colour ?? DEFAULT_COLOUR}
        onChange={(event) => handleChange(event.target.value)}
        aria-label="Account colour"
      />
      <span className="colour-swatch__preview" style={{ backgroundColor: colour ?? 'transparent' }} aria-hidden="true" />
      <button type="button" className="colour-swatch__reset" onClick={handleReset}>
        Default
      </button>
    </span>
  );
};

export default ColourSwatch;
