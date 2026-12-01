import Badge from './Badge.jsx';

/**
 * Code of a layer, with its full name as a tooltip.
 * @param {{ layer: { code: string, name: string } }} props
 */
export default function LayerBadge({ layer }) {
  return (
    <span title={layer.name}>
      <Badge className="font-mono">{layer.code}</Badge>
    </span>
  );
}
