import { ChannelsStrip } from "@/components/Blocks/ChannelsStrip";
import { FaqSection } from "@/components/Blocks/FaqSection";
import { FeaturesSection } from "@/components/Blocks/FeatureSection";
import Hero from "@/components/Blocks/Hero";
import { PricingSection } from "@/components/Blocks/PricingSection";

export default function Home() {
  return (
    <main className="min-h-screen bg-white dark:bg-black">
      <div className="mx-auto max-w-7xl px-6 pt-40">
        <Hero />
        <ChannelsStrip />
        <FeaturesSection />
        <PricingSection />
        <FaqSection />
      </div>
    </main>
  );
}
