import ProductPage, { productMetadata } from "../lib/products/ProductPage";

export const metadata = productMetadata("golfsoftware");

export default function Page() {
  return <ProductPage slug="golfsoftware" />;
}
