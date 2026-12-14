import ProductPage, { productMetadata } from "../lib/products/ProductPage";

export const metadata = productMetadata("automationsoftware");

export default function Page() {
  return <ProductPage slug="automationsoftware" />;
}
