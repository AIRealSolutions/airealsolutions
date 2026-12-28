import { clock, type ProductVideo } from "../lib/products/videos";

export default function VideoCard({ v }: { v: ProductVideo }) {
  return (
    <a className="vid-card" href={v.path}>
      <span className="vid-thumb"><img src={v.poster} alt="" width={1280} height={720} loading="lazy" /><span>{clock(v.seconds)}</span></span>
      <strong>{v.product.name}</strong>
      <small>{v.product.headline}</small>
    </a>
  );
}
