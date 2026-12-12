const STORAGE_KEY = 'account-colours';

type ColourMap = Record<string, string>;

const readColours = (): ColourMap => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ColourMap) : {};
  } catch {
    return {};
  }
};

const writeColours = (colours: ColourMap) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(colours));
};

export const useAccountColours = () => {
  const getColour = (id: string): string | undefined => readColours()[id];

  const setColour = (id: string, value: string) => {
    const colours = readColours();
    colours[id] = value;
    writeColours(colours);
  };

  const resetColour = (id: string) => {
    const colours = readColours();
    delete colours[id];
    writeColours(colours);
  };

  return { getColour, setColour, resetColour };
};
