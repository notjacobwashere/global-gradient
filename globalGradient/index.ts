/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 notjacobwashere
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./styles.css";

import { definePluginSettings } from "@api/Settings";
import definePlugin, { OptionType } from "@utils/types";
import { DisplayNameStyles } from "@vencord/discord-types";
import { findByCodeLazy } from "@webpack";
import { AccessibilityStore, GuildMemberStore, React, UserStore, useStateFromStores } from "@webpack/common";
import type { ReactElement, ReactNode } from "react";

type ColorStrings = {
    primaryColor?: string | null;
    secondaryColor?: string | null;
    tertiaryColor?: string | null;
};

const holographic = {
    primaryColor: "#a9c9ff",
    secondaryColor: "#ffbbec",
    tertiaryColor: "#ffc3a0",
};

const useDisplayNameFont = findByCodeLazy<(props: { displayNameStyles?: DisplayNameStyles | null; }) => string>(
    'location:"useDisplayNameStylesFont"',
);
const useEmojiText = findByCodeLazy<(text: string | null, className: string) => ReactNode>(
    '`emoji${',
);

function EmojiText({ text }: { text: string; }) {
    return React.createElement(React.Fragment, null, useEmojiText(text, "vc-global-gradient-emoji"));
}

function preserveEmojiChildren(node: ReactNode): ReactNode {
    if (typeof node === "string") return React.createElement(EmojiText, { text: node });
    if (Array.isArray(node)) return React.Children.map(node, preserveEmojiChildren);
    if (React.isValidElement<{ children?: ReactNode; }>(node) && node.props.children != null) {
        return React.cloneElement(node, {}, preserveEmojiChildren(node.props.children));
    }
    return node;
}

// ShowMeYourName provides an ErrorBoundary around a function that renders plain
// strings. Preserve its own formatting and segment the strings after rendering.
function EmojiCompatibleName({ render, props }: { render: (props: unknown) => ReactNode; props: unknown; }) {
    return React.createElement(React.Fragment, null, preserveEmojiChildren(render(props)));
}

type NameRenderer = (props: unknown) => ReactElement<{ children?: ReactNode; }>;
let restoreNameRenderer: (() => void) | undefined;

const settings = definePluginSettings({
    gradientUserMentions: {
        type: OptionType.BOOLEAN,
        description: "Use role gradients on direct @username mentions, including your own holographic style when enabled.",
        default: false,
        restartNeeded: true,
    },
    glowingSelfMentions: {
        type: OptionType.BOOLEAN,
        description: "Add a holographic halo around direct mentions of your account when Gradient User Mentions and Holographic Self are enabled.",
        default: false,
    },
    holographicSelf: {
        type: OptionType.BOOLEAN,
        description: "Use Discord's holographic style for your own name in chats and member lists, including DMs.",
        default: false,
        restartNeeded: true,
    },
});

export default definePlugin({
    name: "GlobalGradient",
    description: "Shows solid server role colors as native gradients on your client.",
    authors: [{ name: "notjacobwashere", id: 0n }],
    settings,

    start() {
        const namePlugin = Vencord.Plugins.plugins.ShowMeYourName as unknown as { renderUsername?: NameRenderer; } | undefined;
        const original = namePlugin?.renderUsername;
        if (!namePlugin || !original) return;

        const renderUsername: NameRenderer = props => {
            const boundary = original.call(namePlugin, props);
            const child = boundary?.props.children;
            if (!React.isValidElement(child) || typeof child.type !== "function") return boundary;

            return React.cloneElement(boundary, {}, React.createElement(EmojiCompatibleName, {
                render: child.type as (props: unknown) => ReactNode,
                props: child.props,
            }));
        };

        namePlugin.renderUsername = renderUsername;
        restoreNameRenderer = () => {
            if (namePlugin.renderUsername === renderUsername) namePlugin.renderUsername = original;
        };
    },

    stop() {
        restoreNameRenderer?.();
        restoreNameRenderer = undefined;
    },

    patches: [
        {
            // Enhance the derived display strings as Discord normalizes roles.
            find: /colorStrings:null!=\i\.colors\?\(0,\i\.\i\)\(\i\.colors\):null/,
            all: true,
            replacement: {
                match: /colorStrings:(null!=(\i)\.colors\?\(0,\i\.\i\)\(\2\.colors\):null)/g,
                replace: "colorStrings:$self.roleColors($1,$2.color)",
            },
        },
        {
            // Restore saved gradients in display components after a server loses Role Styles.
            find: /return \i&&\i\?\i:null\},\i:function\(\i,\i,\i\)\{let \i=\(0,\i\.\i\)\(\i,\i\),\i=null!=\i&&null!=\i\.primaryColor&&null!=\i\.secondaryColor/,
            replacement: {
                match: /(let \i=\(0,\i\.\i\)\(\i,\i\),\i=null!=(\i)&&null!=\2\.primaryColor&&null!=\2\.secondaryColor;return )(\i&&\i\?\2:null)/g,
                replace: "$1$self.visibleColors($3,$2,arguments[1])",
            },
        },
        {
            find: "Result cannot be null because the message is not null",
            replacement: {
                match: /(let\{user:(\i),channel:\i,guild:\i,memberColorRole:.*?;return )([^;]+?displayNameStyles:\i\})(?=\})/,
                replace: "$1$self.styleAuthor($2?.id,$3)",
            },
        },
        {
            find: "data-username-has-gradient",
            replacement: {
                match: /(\{nick:\i,colorString:\i,colorStrings:(\i),colorRoleName:\i,displayNameStyles:(\i)\}=\i.{0,650}?)(\i&&\(0,\i\.\i\)\(\i\))(,(\i)=\i&&\i,\i=\i\?\.isPrivate\(\)&&null!=\3)/,
                replace: "$1($4||$self.hasGradientStyle($2))$5&&!($6&&$self.isHolographicStyle($2))",
            },
        },
        {
            find: 'location:"BaseMessage"',
            replacement: {
                // Discord's gradient layout lets the blurred halo extend past the message header.
                match: /(\i=)(\(0,\i\.\i\)\((\i)\?\.guildId,\i\)&&\(0,\i\.\i\)\(\3\))(?=,\[\i,\i\]=\i\.useState\(!1\))/,
                replace: "$1($2||$self.hasGradientStyle($3?.colorStrings))",
            },
        },
        {
            // Direct mentions normally render raw text inside their gradient span.
            // Reuse Discord's emoji segmentation, just as message author names do.
            find: /roleColors:\i,iconType:\i,onMouseEnter:\i,onMouseLeave:/,
            group: true,
            replacement: [
                {
                    match: /(\{ref:\i,children:(\i),className:\i,color:\i,roleColors:\i,iconType:\i,onMouseEnter:\i,onMouseLeave:\i,\.\.\.\i\}=\i,)/,
                    replace: "$1globalGradientEmojiText=(0,$self.useEmojiText)(typeof $2===\"string\"?$2:null,\"vc-global-gradient-emoji\"),",
                },
                {
                    match: /(:null!=\i\?\(0,\i\.jsx\)\("span",\{style:\{\.\.\.\i\},className:\i,children:)(\i)(?=\}\):\2)/,
                    replace: "$1globalGradientEmojiText??$2",
                },
            ],
        },
        {
            find: ".USER_MENTION)",
            predicate: () => settings.store.gradientUserMentions,
            group: true,
            replacement: [
                {
                    match: /(\{className:(\i),userId:(\i),channelId:\i,parsedUserId:\i.{0,650}?,(\i)=null!=\i\?\i\.getGuildId\(\):null,)/,
                    replace: "$1globalGradientMentionStyle=$self.useUserMentionStyle($4,$3,$2),",
                },
                {
                    match: /(\{ref:\i,className:\i,onContextMenu:\i,\.\.\.\i,)(?=children:)/,
                    replace: "$1...globalGradientMentionStyle,",
                },
            ],
        },
        {
            find: /children:null==\i\?`<@\$\{\i\}>`:`@\$\{\i\}`/,
            predicate: () => settings.store.gradientUserMentions,
            group: true,
            replacement: [
                {
                    match: /(\{id:(\i),name:\i,targetRef:\i,popoutProps:\i,onContextMenu:\i)(\}=\i;return\(0,\i\.jsx\)\(\i\.\i,\{ref:\i,\.\.\.\i,)/,
                    replace: "$1,guildId$3...$self.useUserMentionStyle(guildId,$2),",
                },
                {
                    match: /(\{id:(\i),guildId:(\i),channelId:\i\}=\i[^;]{0,850}?targetRef:\i,popoutProps:\i,onContextMenu:\i)(\}\),\[)(?=\2,)/,
                    replace: "$1,guildId:$3$4$3,",
                },
            ],
        },
        {
            find: /\?\.colorStrings,\i=\i&&null!=\i&&null!=\i\.primaryColor&&null!=\i\.secondaryColor;function/,
            group: true,
            replacement: [
                {
                    match: /(authorId:(\i)\?\.id,shouldSubscribe:[^}]+\}\),\i\.useCallback\(\i=>\(\i,\i\)=>\{let \i=)(\i\?\.colorStrings)/,
                    replace: "$1$self.userColors($3,$2?.id)",
                },
                {
                    match: /(,\i=)(\i)&&null!=(\i)(&&null!=\3\.primaryColor&&null!=\3\.secondaryColor;function \i\(\i,\i\)\{if\(!\i\|\|null==\i\|\|null!=\i)(?=\)return)/,
                    replace: "$1($2||$self.hasGradientStyle($3))&&null!=$3$4||$self.hasGradientStyle($3)",
                },
            ],
        },
        {
            find: /colors:\i\?\i\.colorStrings:null,background:!1,tooltip:!1/,
            replacement: {
                match: /colors:(\i)\?(\i)\.colorStrings:null(?=,background:!1,tooltip:!1|\}\)\}\)\))/g,
                replace: "colors:$self.visibleColors($1?$2.colorStrings:null,$2.colorStrings,void 0)",
            },
        },
        {
            find: /leadingAccessory:\{type:"roleDot",variant:/,
            replacement: {
                match: /(\i)&&(?=(\i)\.colorStrings\?\.primaryColor!=null&&\2\.colorStrings\?\.secondaryColor!=null\?\2\.colorStrings:null)/,
                replace: "($1||$self.hasGradientStyle($2.colorStrings))&&",
            },
        },
        {
            find: /roleColors:\i\?\{primaryColor:\i\.colors\?\.primary_color,secondaryColor:/,
            replacement: {
                match: /roleColors:(\i\?\{primaryColor:(\i)\.colors\?\.primary_color,secondaryColor:\2\.colors\?\.secondary_color,tertiaryColor:\2\.colors\?\.tertiary_color\}:null)/,
                replace: "roleColors:$self.mentionColors($1,$2.colorStrings)",
            },
        },
        {
            find: /\i&&null!=(\i)\?\1\.colorStrings:null,\i=\i\.useRef\(null\);function/,
            replacement: {
                match: /(\i)=(\i&&null!=(\i)\?\3\.colorStrings:null)(?=,\i=\i\.useRef\(null\);function)/,
                replace: "$1=$self.visibleColors($2,$3?.colorStrings,void 0)",
            },
        },
    ],

    roleColors(colors: ColorStrings | null, color: number): ColorStrings | null {
        if (colors?.secondaryColor != null || colors?.tertiaryColor != null
            || !Number.isInteger(color) || color <= 0 || color > 0xffffff) return colors;

        const red = color >> 16;
        const green = (color >> 8) & 255;
        const blue = color & 255;
        const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
        const target = luminance < 145 ? 255 : 0;
        const shade = (channel: number) => Math.round(channel + (target - channel) * 0.2);
        const hex = (rgb: number) => "#" + rgb.toString(16).padStart(6, "0");

        return {
            primaryColor: colors?.primaryColor ?? hex(color),
            secondaryColor: hex((shade(red) << 16) | (shade(green) << 8) | shade(blue)),
            tertiaryColor: null,
        };
    },

    visibleColors(original: ColorStrings | null, colors: ColorStrings | null | undefined, subject: unknown) {
        // The user hook passes a user ID. Role components pass the role object.
        if (typeof subject === "string" && this.isSelf(subject)) return holographic;
        return this.hasGradientStyle(colors) ? colors : original;
    },

    hasGradientStyle(colors: ColorStrings | null | undefined): colors is ColorStrings & { primaryColor: string; secondaryColor: string; } {
        return colors?.primaryColor != null && colors.secondaryColor != null;
    },

    isHolographicStyle(colors: ColorStrings | null | undefined) {
        return colors === holographic;
    },

    useEmojiText,

    userColors(colors: ColorStrings | null | undefined, userId: string | undefined) {
        return this.isSelf(userId) ? holographic : colors;
    },

    useUserMentionStyle(guildId: string | null | undefined, userId: string, className?: string) {
        const { glowingSelfMentions } = settings.use(["glowingSelfMentions"]);
        const member = useStateFromStores([GuildMemberStore], () => guildId ? GuildMemberStore.getMember(guildId, userId) : undefined, [guildId, userId]);
        const user = useStateFromStores([UserStore], () => UserStore.getUser(userId), [userId]);
        const roleStyle = useStateFromStores([AccessibilityStore], () => AccessibilityStore.roleStyle);
        const font = useDisplayNameFont({ displayNameStyles: member?.displayNameStyles ?? user?.displayNameStyles });
        const colors = this.userColors(member?.colorStrings, userId);
        if (roleStyle !== "username" || !colors?.primaryColor || !colors.secondaryColor) return undefined;

        const glow = glowingSelfMentions && this.isHolographicStyle(colors);
        return {
            roleColors: colors,
            className: [className, font, glow && "vc-global-gradient-self-mention-glow"].filter(Boolean).join(" "),
        };
    },

    mentionColors(original: { primaryColor?: number; secondaryColor?: number | null; tertiaryColor?: number | null; } | null, colors?: ColorStrings | null) {
        if (original?.secondaryColor != null || !this.hasGradientStyle(colors)) return original;

        return {
            primaryColor: parseInt(colors.primaryColor.slice(1), 16),
            secondaryColor: parseInt(colors.secondaryColor.slice(1), 16),
            tertiaryColor: colors.tertiaryColor == null ? null : parseInt(colors.tertiaryColor.slice(1), 16),
        };
    },

    isSelf(userId: string | undefined) {
        try {
            return settings.store.holographicSelf && userId != null && UserStore.getCurrentUser()?.id === userId;
        } catch {
            return false;
        }
    },

    styleAuthor<T extends { colorString: string | null; colorStrings: ColorStrings | null; }>(userId: string | undefined, author: T): T {
        return this.isSelf(userId)
            ? { ...author, colorString: holographic.primaryColor, colorStrings: holographic }
            : author;
    },
});


