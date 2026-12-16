import FactoryLogin from "./FactoryLogin";

export const metadata={
  title:"Factory Login",
  description:"Sign in to the AI Real Solutions Software + Automation Factory.",
  robots:{index:false,follow:true}
};

export default function LoginPage(){
  return <main>
    <header className="site-header"><a className="brand" href="/"><span className="brand-mark"><img src="/brand/lightbulb-ai.svg" alt="AI" width="64" height="64" /></span><span>Real Solutions</span></a><nav><a href="/factory">Factory</a><a href="/products">Products</a><a href="/build">New Project</a></nav></header>
    <FactoryLogin/>
  </main>;
}
