import stamp from './seal/selo.svg?raw';

const SYMBOL = 'M23.07 10.26L50 86L66 48H97.96A48 48 0 1 1 23.07 10.26ZM38.52 3.39A48 48 0 0 1 66.32 4.86L51 50Z';

/** Author's mark. It always takes the colour of the text around it. */
export const Symbol = ({ size = 22 }: { size?: number }) => (
  <svg viewBox="0 0 100 100" width={size} height={size} fill="currentColor" aria-hidden="true">
    <path d={SYMBOL} />
  </svg>
);

/** The full stamp, once per page. The file comes with the repository, so its markup is ours. */
export const Stamp = () => <div className="stamp" dangerouslySetInnerHTML={{ __html: stamp }} />;
