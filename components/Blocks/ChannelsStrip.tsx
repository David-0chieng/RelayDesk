import {
    IconBrandFacebook,
    IconBrandInstagram,
    IconBrandWhatsapp,
    IconMail,
    IconMessageCircle,
} from "@tabler/icons-react";

const channels = [
    { name: "WhatsApp", icon: IconBrandWhatsapp },
    { name: "Instagram", icon: IconBrandInstagram },
    { name: "Facebook", icon: IconBrandFacebook },
    { name: "Email", icon: IconMail },
    { name: "Website chat", icon: IconMessageCircle },
];

export function ChannelsStrip() {
    return (
        <section id="channels" aria-labelledby="channels-heading" className="scroll-mt-24 pb-12 sm:pb-16 lg:pb-20 pt-24">
            <h2 id="channels-heading" className="font-medium text-muted-foreground text-center mb-8">
                Answer customers on the channels they already use
            </h2>
            <ul className="mx-auto flex max-w-4xl flex-wrap items-center justify-center gap-x-10 gap-y-5 sm:gap-x-14">
                {channels.map(({ name, icon: Icon }) => (
                    <li
                        key={name}
                        className="flex items-center gap-2.5 text-lg font-semibold whitespace-nowrap text-neutral-500 dark:text-neutral-400"
                    >
                        <Icon className="size-7" stroke={1.6} aria-hidden="true" />
                        {name}
                    </li>
                ))}
            </ul>
        </section>
    );
}
