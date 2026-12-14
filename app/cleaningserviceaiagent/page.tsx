import ProductPage, { productMetadata } from "../lib/products/ProductPage";

export const metadata = productMetadata("cleaningserviceaiagent");

export default function Page() {
  return <ProductPage slug="cleaningserviceaiagent" />;
}
