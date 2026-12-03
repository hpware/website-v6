// Shape of the Contributions and Projects JSON files.
export interface ContributionLink {
    label: string;
    url: string;
}

export interface ContributionItem {
    slug: string;
    title: string;
    description: string;
    isUnmaintained?: boolean;
    categories: string[];
    links: ContributionLink[];
}

export interface ContributionSection {
    id: string;
    title: string;
    description: string | null;
    items: ContributionItem[];
}
