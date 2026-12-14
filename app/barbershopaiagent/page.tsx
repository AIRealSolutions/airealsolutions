import ProductPage, { productMetadata } from "../lib/products/ProductPage";

export const metadata = productMetadata("barbershopaiagent");

export default function Page() {
  return <ProductPage slug="barbershopaiagent" />;
}
