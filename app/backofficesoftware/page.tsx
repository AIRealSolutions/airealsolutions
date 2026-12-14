import ProductPage, { productMetadata } from "../lib/products/ProductPage";

export const metadata = productMetadata("backofficesoftware");

export default function Page() {
  return <ProductPage slug="backofficesoftware" />;
}
