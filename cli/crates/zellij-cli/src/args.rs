//! Command definitions, shortcuts and completion share one argument schema.
use clap::{CommandFactory, FromArgMatches, Parser, Subcommand};
use zellij_core::delivery::ImagePlatform;
use zellij_core::features::Features;
use zellij_core::site::SiteInput;

#[derive(clap::ValueEnum, Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum DevBackend {
    Cached,
    Container,
}

// Each flattened shortcut declares its spelling, descriptive route, and mapping
// once. Its argument type is also used by the descriptive command. Normalizing
// before dispatch keeps global-option policy and all side effects identical.
macro_rules! shortcuts {
    (args { $( $variant:ident($args:ty) => ($short:literal, $full:literal, $map:expr); )* }
     unit { $( $unit:ident => ($unit_short:literal, $unit_full:literal, $command:expr); )* }) => {
        #[derive(Subcommand, Debug, PartialEq, Eq)]
        pub(crate) enum Shortcut {
            $( #[command(name = $short, about = concat!("Shortcut for `zel ", $full, "`."))]
            $variant($args), )*
            $( #[command(name = $unit_short, about = concat!("Shortcut for `zel ", $unit_full, "`."))]
            $unit, )*
        }
        impl Shortcut {
            fn into_command(self) -> Command {
                match self {
                    $( Self::$variant(args) => ($map)(args), )*
                    $( Self::$unit => $command, )*
                }
            }
        }
        const SHORTCUTS: &[(&str, &str)] = &[
            $( ($short, $full), )*
            $( ($unit_short, $unit_full), )*
        ];
    };
}

shortcuts! {
    args {
        BuildPdf(BuildArgs) => ("bp", "build --pdf", |mut a: BuildArgs| { a.pdf.pdf = true; Command::Build(a) });
        BuildStatic(BuildArgs) => ("bs", "build --target static", |mut a: BuildArgs| { a.target = Some("static".into()); Command::Build(a) });
        ViewWatch(ViewArgs) => ("vw", "view --watch", |mut a: ViewArgs| { a.watch = true; Command::View(a) });
        Lint(CheckArgs) => ("lint", "check --deep --strict", |mut a: CheckArgs| { a.deep = true; a.strict = true; Command::Check(a) });
        Pdf(PdfArgs) => ("pdf", "export pdf", |a| Command::Export { format: ExportFormat::Pdf(a) });
        Create(NewSiteArgs) => ("create", "new site", |a| Command::New(NewTarget::Site(a)));
        Init(NewPortableArgs) => ("init", "new portable", |a| Command::New(NewTarget::Portable(a)));
        App(NewAppArgs) => ("na", "new app", |a| Command::New(NewTarget::App(a)));
        Docs(NewDocsArgs) => ("nd", "new docs", |a| Command::New(NewTarget::Docs(a)));
        Section(NewSectionArgs) => ("ns", "new section", |a| Command::New(NewTarget::Section(a)));
        Page(NewPageArgs) => ("np", "new page", |a| Command::New(NewTarget::Page(a)));
        Guide(NewGuideArgs) => ("ng", "new guide", |a| Command::New(NewTarget::Guide(a)));
        Project(NewProjectArgs) => ("npr", "new project", |a| Command::New(NewTarget::Project(a)));
        StaticImage(SiteImageArgs) => ("si", "image static", |a| Command::Image { action: ImageAction::Static(a) });
        NextImage(SiteImageArgs) => ("ni", "image next", |a| Command::Image { action: ImageAction::Next(a) });
        ImageRun(ImageRunArgs) => ("ir", "image run", |a| Command::Image { action: ImageAction::Run(a) });
        ImagePush(ImagePushArgs) => ("ip", "image push", |a| Command::Image { action: ImageAction::Push(a) });
        Dockerfile(ImageDockerfileArgs) => ("idf", "image dockerfile", |a| Command::Image { action: ImageAction::Dockerfile(a) });
    }
    unit {
        Sections => ("sections", "list sections", Command::List(ListTarget::Sections));
        Presets => ("presets", "list presets", Command::List(ListTarget::Presets));
        Themes => ("themes", "list themes", Command::List(ListTarget::Themes));
        Fonts => ("fonts", "list fonts", Command::List(ListTarget::Fonts));
        Formats => ("formats", "list formats", Command::List(ListTarget::Formats));
        Targets => ("targets", "list targets", Command::List(ListTarget::Targets));
    }
}

impl Cli {
    /// The same tree is used for parsing, help, and generated completions.
    fn command_tree() -> clap::Command {
        let mut command = Self::command();
        fn describe_aliases(command: &mut clap::Command, prefix: &str) {
            for child in command.get_subcommands_mut() {
                let aliases: Vec<_> = child
                    .get_visible_aliases()
                    .map(|alias| format!("zel {prefix}{alias}"))
                    .collect();
                if !aliases.is_empty() {
                    *child = child
                        .clone()
                        .after_help(format!("Also accepted: {}", aliases.join(", ")));
                }
                describe_aliases(child, &format!("{prefix}{} ", child.get_name()));
            }
        }
        describe_aliases(&mut command, "");
        for (short, full) in SHORTCUTS {
            let mut leaf = &mut command;
            for part in full
                .split_whitespace()
                .take_while(|part| !part.starts_with('-'))
            {
                leaf = leaf
                    .find_subcommand_mut(part)
                    .expect("shortcut target exists");
            }
            let previous = leaf
                .get_after_help()
                .map(ToString::to_string)
                .unwrap_or_default();
            *leaf = leaf
                .clone()
                .after_help(format!("{previous}\nShortcut: zel {short} = zel {full}"));
        }
        command
    }

    fn from_matches(matches: &clap::ArgMatches) -> Result<Self, clap::Error> {
        let mut cli = Self::from_arg_matches(matches)?;
        if let Command::Shortcut(shortcut) = cli.command {
            shortcut.validate()?;
            cli.command = shortcut.into_command();
        }
        if let Command::Netlify(options) = cli.command {
            cli.command = Command::Deploy {
                provider: Some("netlify".into()),
                options,
            };
        }
        if let Command::S3(options) = cli.command {
            cli.command = Command::Deploy {
                provider: Some("s3".into()),
                options,
            };
        }
        if let Command::Railway(options) = cli.command {
            cli.command = Command::Deploy {
                provider: Some("railway".into()),
                options,
            };
        }
        if let Command::Fly(options) = cli.command {
            cli.command = Command::Deploy {
                provider: Some("fly".into()),
                options,
            };
        }
        if let Command::GithubPages(options) = cli.command {
            cli.command = Command::Deploy {
                provider: Some("github-pages".into()),
                options,
            };
        }
        if let Command::Vercel(options) = cli.command {
            cli.command = Command::Deploy {
                provider: Some("vercel".into()),
                options,
            };
        }
        if let Command::Cloudflare(options) = cli.command {
            cli.command = Command::Deploy {
                provider: Some("cloudflare".into()),
                options,
            };
        }
        if let Some(root) = cli.site_root.take() {
            cli.command
                .select_root(SiteInput::from(root.as_str()), "--site-root")?;
        }
        if let Some(config) = cli.config.take() {
            cli.command
                .select_root(SiteInput::Config(config.into()), "--config")?;
        }
        Ok(cli)
    }

    /// Change only this process's directory, before handlers start threads or
    /// subprocesses. All existing relative-path rules then share one base.
    pub(crate) fn apply_working_directory(&self) -> zellij_core::Result<()> {
        if let Some(cwd) = &self.cwd {
            std::env::set_current_dir(cwd).map_err(|error| {
                zellij_core::Error::InvalidArgument(format!("cannot use --cwd {cwd:?}: {error}"))
            })?;
        }
        Ok(())
    }

    fn parse_tokens(
        args: impl IntoIterator<Item = impl Into<std::ffi::OsString>>,
    ) -> Result<Self, clap::Error> {
        let args: Vec<std::ffi::OsString> = args.into_iter().map(Into::into).collect();
        let no_color = args
            .iter()
            .skip(1)
            .take_while(|arg| *arg != "--")
            .any(|arg| arg == "--no-color")
            || std::env::var_os("NO_COLOR").is_some_and(|value| !value.is_empty());
        let parsed = (|| {
            let mut command = Self::command_tree();
            if no_color {
                command = command.color(clap::ColorChoice::Never);
            }
            let matches = command.try_get_matches_from(&args)?;
            // Clap propagates the deepest global value over its parents, discarding
            // evidence of repetition across command levels. Validate accepted tokens
            // before normalization. No argument permits bare hyphen-prefixed values;
            // equals-form values and everything after -- remain literal and untouched.
            let flags = ["--cwd", "--site-root", "--config"];
            let mut seen = [false; 3];
            for arg in args.iter().skip(1).take_while(|arg| *arg != "--") {
                let Some(arg) = arg.to_str() else { continue };
                for (index, flag) in flags.iter().enumerate() {
                    if arg == *flag
                        || arg
                            .strip_prefix(flag)
                            .is_some_and(|rest| rest.starts_with('='))
                    {
                        if seen[index] {
                            let message = format!(
                                "{flag} may be specified only once, including across subcommands"
                            );
                            return Err(Self::command_tree()
                                .error(clap::error::ErrorKind::ArgumentConflict, message));
                        }
                        seen[index] = true;
                    }
                }
            }
            let mut cli = Self::from_matches(&matches)?;
            cli.no_color |= no_color;
            if cli.quiet && cli.verbose {
                return Err(Self::command_tree().error(
                    clap::error::ErrorKind::ArgumentConflict,
                    "--quiet and --verbose cannot be combined, including across subcommands",
                ));
            }
            Ok(cli)
        })();
        parsed.map_err(|mut error: clap::Error| {
            if no_color {
                error = error.with_cmd(&Self::command_tree().color(clap::ColorChoice::Never));
            }
            error
        })
    }

    pub(crate) fn parse_args() -> Self {
        Self::parse_tokens(std::env::args_os()).unwrap_or_else(|err| err.exit())
    }
}

pub(crate) fn completions(shell: clap_complete::Shell) -> zellij_core::Result<()> {
    use std::io::Write as _;
    // Generators expect an infallible writer; buffer first so a closed stdout
    // is an ordinary IO error rather than a panic inside the generator.
    let mut script = Vec::new();
    clap_complete::generate(shell, &mut Cli::command_tree(), "zel", &mut script);
    std::io::stdout().lock().write_all(&script)?;
    Ok(())
}

#[derive(Parser, Debug, PartialEq, Eq)]
#[command(
    name = "zel",
    version,
    about = "Turn a folder of content into a documentation site.",
    long_about = None,
)]
pub(crate) struct Cli {
    #[command(subcommand)]
    pub(crate) command: Command,

    /// JSON output for context, list, explain, detect, version, doctor, check and templates.
    #[arg(long, global = true)]
    pub(crate) json: bool,

    /// Suppress routine progress; keep requested data, warnings and errors.
    #[arg(long, short = 'q', global = true, conflicts_with = "verbose")]
    pub(crate) quiet: bool,

    /// Include execution details and timing on stderr, without raw arguments/env.
    #[arg(long, global = true, conflicts_with = "quiet")]
    pub(crate) verbose: bool,

    /// Disable terminal colors (also enabled by a nonempty NO_COLOR variable).
    #[arg(long, global = true)]
    pub(crate) no_color: bool,

    /// PDF compiler: verified downloadable cache (default), or an explicitly selected container.
    #[arg(
        long,
        global = true,
        value_enum,
        env = "ZEL_PDF_BACKEND",
        default_value = "cached"
    )]
    pub(crate) pdf_backend: crate::pdf::Backend,

    /// Resolve all relative paths from this existing directory.
    #[arg(long, global = true, value_name = "DIRECTORY", value_hint = clap::ValueHint::DirPath,
        value_parser = clap::builder::NonEmptyStringValueParser::new())]
    pub(crate) cwd: Option<String>,

    /// Select an existing site/content root (or editable wrapper for features).
    /// Conflicts with another site argument; creation/import destinations are separate.
    #[arg(long, global = true, value_name = "DIRECTORY", value_hint = clap::ValueHint::DirPath,
        value_parser = clap::builder::NonEmptyStringValueParser::new())]
    pub(crate) site_root: Option<String>,

    /// Select a YAML configuration file instead of discovering zel.yaml.
    #[arg(long, global = true, value_name = "FILE", conflicts_with = "site_root",
        value_hint = clap::ValueHint::FilePath,
        value_parser = clap::builder::NonEmptyStringValueParser::new())]
    pub(crate) config: Option<String>,
}

#[derive(Subcommand, Debug, PartialEq, Eq)]
pub(crate) enum Command {
    /// Compile one Markdown, MDX or YAML document to a standalone HTML file.
    Html(DocumentArgs),

    /// Compile one document to HTML or PDF, inferred from the output extension.
    Compile(DocumentArgs),

    /// Create portable Markdown, hosted content, an app, a section, a page or a guide.
    #[command(subcommand)]
    New(NewTarget),

    /// Browse templates, their renderer, variables and supported outputs.
    Templates(TemplatesArgs),

    /// Show a section type's fields, defaults and allowed values.
    #[command(visible_alias = "ex")]
    Explain {
        /// A section type — `zel list sections` for all of them.
        section_type: String,
    },

    /// List what this build knows about.
    #[command(subcommand)]
    List(ListTarget),

    /// Write the reference an AI agent authors a content folder from.
    ///
    /// Needs neither Docker nor Node: generated from the engine's schemas at
    /// release time and compiled into this binary.
    #[command(visible_alias = "ctx")]
    Context {
        /// Where to write it. Defaults to standard output.
        file: Option<String>,
    },

    /// Say what tool a documentation folder was written for.
    Detect { dir: String },

    /// Convert documentation written for another tool into a new folder.
    #[command(visible_alias = "cv")]
    Convert(ImportArgs),

    /// Validate portable Markdown natively, or hosted content using its engine.
    #[command(visible_alias = "c")]
    Check(CheckArgs),

    /// Authoring server: native portable watch/preview or hosted Next.js development.
    Dev {
        /// Site root or explicit legacy content folder; defaults to ./zel.yaml or ./docs/zellij/zel.yaml.
        dir: Option<SiteInput>,

        #[arg(long)]
        port: Option<u16>,
        /// Bind IP (or localhost). Default: portable 127.0.0.1; hosted 0.0.0.0.
        #[arg(long, value_parser = zellij_core::network::parse_host)]
        host: Option<std::net::IpAddr>,
        /// Open the site in the default browser after startup succeeds.
        #[arg(long)]
        open: bool,
        /// Browser executable, passed the URL as one argument; implies --open.
        #[arg(long)]
        browser: Option<String>,
        /// Override this session: maths, diagrams, maths,diagrams, all, or none.
        #[arg(long)]
        features: Option<Features>,
        /// Use the verified cache (default), or the explicitly selected container engine.
        #[arg(long, value_enum, env = "ZEL_DEV_BACKEND", default_value = "cached")]
        dev_backend: DevBackend,
        /// Require previously downloaded renderer, sources and development dependencies.
        #[arg(long)]
        offline: bool,
        #[command(flatten)]
        pdf: PdfSelection,
    },

    /// Build the site.
    #[command(visible_alias = "b")]
    Build(BuildArgs),

    /// Export a publication in another format.
    Export {
        #[command(subcommand)]
        format: ExportFormat,
    },

    /// Build and deploy static HTML or an image; omitted provider uses saved publication.
    #[command(
        after_help = "Shortcuts: zel netlify [site], zel cf [site], zel vc [site], zel ghp [site] --prod, zel s3 [site] --prod, zel fly [site] --prod, zel rw [site] --prod. Bare zel deploy is equivalent to zel publish."
    )]
    Deploy {
        /// netlify, cloudflare, vercel, github-pages, s3, fly or railway. With no provider, use zel.yaml's publish settings.
        provider: Option<String>,
        #[command(flatten)]
        options: DeliveryArgs,
    },

    /// Shortcut for `zel deploy netlify`.
    Netlify(DeliveryArgs),

    /// Shortcut for `zel deploy cloudflare` (Cloudflare Pages).
    #[command(visible_alias = "cf")]
    Cloudflare(DeliveryArgs),

    /// Shortcut for `zel deploy vercel`.
    #[command(visible_alias = "vc")]
    Vercel(DeliveryArgs),

    /// Shortcut for `zel deploy github-pages` (requires --prod).
    #[command(visible_alias = "ghp")]
    GithubPages(DeliveryArgs),

    /// Shortcut for `zel deploy s3` (requires --prod).
    S3(DeliveryArgs),
    /// Build and deploy an image to an existing Fly app (requires --prod).
    Fly(DeliveryArgs),
    /// Shortcut for `zel deploy railway` (alias: rw; requires --prod).
    #[command(visible_alias = "rw")]
    Railway(DeliveryArgs),

    /// Build, run and push container images.
    Image {
        #[command(subcommand)]
        action: ImageAction,
    },

    /// Generate GitHub/GitLab/CircleCI configuration; `ci run` dispatches GitHub only.
    Ci(Box<CiArgs>),

    /// Detect, convert and validate in one step.
    #[command(visible_alias = "mig")]
    Migrate(ImportArgs),

    /// Build once and deliver using saved publication settings.
    #[command(visible_alias = "pub")]
    Publish(DeliveryArgs),

    /// Convert, check, build and deploy in one step.
    Ship(ShipArgs),

    /// Serve what `build` produced.
    #[command(visible_alias = "s")]
    Serve {
        /// Configured site or explicit generated output folder.
        dir: Option<SiteInput>,

        #[arg(long)]
        port: Option<u16>,

        /// URL prefix for an export configured with a deployment basePath.
        #[arg(long, default_value = "/")]
        base_path: String,
    },

    /// Build a portable or hosted static site, serve locally, and open a browser.
    #[command(visible_alias = "v")]
    View(ViewArgs),

    /// Canonical formatting for the YAML.
    Fmt {
        dir: Option<SiteInput>,

        /// Exit 1 if anything would change, and write nothing.
        #[arg(long)]
        check: bool,
    },

    /// Validate initially and after edits, without building or serving.
    Watch {
        dir: Option<SiteInput>,
        /// Override selection: native portable, or cached rich file/static validation.
        #[arg(long, value_parser = ["portable", "file", "static"])]
        target: Option<String>,
        /// Require a cached rich renderer; do not download one.
        #[arg(long)]
        offline: bool,
        /// Perform hosted MDX/reference checks; portable checking is already deep.
        #[arg(long)]
        deep: bool,
        /// Report warnings as validation failures.
        #[arg(long)]
        strict: bool,
    },

    /// Diagnose site settings and, when needed, the container runtime.
    Doctor {
        /// Site/content folder; otherwise discover zel.yaml or diagnose the runtime.
        dir: Option<SiteInput>,
    },

    /// Report binary, embedded engine/schema and selected image without a runtime.
    Version,

    /// Download the selected engine image using Docker, Podman or nerdctl.
    Pull {
        /// Override ZELLIJ_IMAGE for this pull only.
        #[arg(long)]
        image: Option<String>,
    },

    /// Upgrade this executable from the stable Zellij GitHub release channel.
    Upgrade(UpgradeArgs),

    /// Create an editable wrapper from cached sources, or an explicitly selected image.
    Eject(EjectArgs),

    /// Select portable or hosted rendering features.
    Features(FeaturesArgs),

    /// Print a shell completion script to standard output.
    #[command(visible_alias = "comp")]
    Completions {
        #[arg(value_enum)]
        shell: clap_complete::Shell,
    },

    #[command(flatten)]
    Shortcut(Shortcut),
}

#[derive(clap::Args, Debug, PartialEq, Eq)]
pub(crate) struct UpgradeArgs {
    /// Exact release, e.g. 0.2.0 or v0.2.0-rc.1. Otherwise use latest stable.
    #[arg(value_name = "VERSION")]
    pub(crate) version: Option<String>,
    /// Include published prereleases when discovering the newest version.
    #[arg(long, conflicts_with_all = ["version", "release_base_url"])]
    pub(crate) preview: bool,
    /// Report the available version without downloading or replacing the binary.
    #[arg(long)]
    pub(crate) check: bool,
    /// Reinstall the same version (older versions are always refused).
    #[arg(long, conflicts_with = "check")]
    pub(crate) force: bool,
    /// HTTPS asset mirror (loopback HTTP allowed); requires an exact VERSION.
    #[arg(long, env = "ZEL_RELEASE_BASE_URL", requires = "version")]
    pub(crate) release_base_url: Option<String>,
}

#[derive(Subcommand, Debug, PartialEq, Eq)]
pub(crate) enum ImageAction {
    /// Build HTML and package it with an HTTP server (portable or hosted).
    Static(SiteImageArgs),
    /// Build the Next.js server image, adapting portable Markdown when needed.
    Next(SiteImageArgs),
    /// The same as `build --target image`.
    Build {
        dir: Option<SiteInput>,

        #[arg(long)]
        tag: Option<String>,
        /// Linux image platform: linux/amd64 or linux/arm64; all publishes both (pub/ship/ci only). Overrides image.platform.
        #[arg(long)]
        platform: Option<ImagePlatform>,
        /// Override this build: maths, diagrams, maths,diagrams, all, or none.
        #[arg(long)]
        features: Option<Features>,
        #[command(flatten)]
        overrides: BuildOverrideArgs,
    },
    /// Run it locally — the last check before it goes anywhere.
    Run(ImageRunArgs),
    /// Push it to a registry.
    Push(ImagePushArgs),
    /// Print a static or Next.js Dockerfile; omitted kind retains the Next recipe.
    Dockerfile(ImageDockerfileArgs),
}

#[derive(clap::Args, Debug, PartialEq, Eq)]
#[command(args_conflicts_with_subcommands = true, subcommand_negates_reqs = true)]
pub(crate) struct CiArgs {
    /// Site root; defaults to . or docs/zellij when zel.yaml is present.
    #[arg(conflicts_with_all = ["site_root", "ci_content"])]
    pub(crate) dir: Option<SiteInput>,
    #[command(flatten)]
    pub(crate) options: CiInitArgs,
    #[command(subcommand)]
    pub(crate) action: Option<CiAction>,
}

#[derive(clap::Args, Debug, Default, PartialEq, Eq)]
pub(crate) struct CiInitArgs {
    /// CI service; overrides ci.system. Defaults to github.
    #[arg(id = "ci_system", long = "system", value_name = "SYSTEM", value_parser = ["github", "gitlab", "circle", "circleci"])]
    pub(crate) system: Option<String>,
    /// Fly/Railway image kind: static (default) or next. Overrides publish.image.
    #[arg(long, value_enum)]
    pub(crate) kind: Option<ImageKind>,
    #[command(flatten)]
    pub(crate) overrides: BuildOverrideArgs,
    /// Freeze rendering features in generated build/delivery commands: maths, diagrams, all, or none.
    #[arg(long)]
    pub(crate) features: Option<Features>,
    /// Legacy spelling of --site-root for workflow generation.
    #[arg(id = "ci_content", long = "content")]
    pub(crate) site_root: Option<SiteInput>,
    /// Exact compatible release version. Overrides ci.zel-version.
    #[arg(long)]
    pub(crate) zel_version: Option<String>,
    /// Linux image platform: linux/amd64 or linux/arm64; all publishes both (pub/ship/ci only). Overrides image.platform.
    #[arg(long)]
    pub(crate) platform: Option<ImagePlatform>,
    /// Override saved delivery with netlify, cloudflare, vercel, github-pages, s3, fly or railway deployment.
    #[arg(long, conflicts_with = "target")]
    pub(crate) deploy: Option<String>,
    /// Legacy override: static validates/builds; image builds/pushes a Next image.
    #[arg(long, value_parser = ["static", "image"], conflicts_with = "deploy")]
    pub(crate) target: Option<String>,
    /// Netlify site ID, Cloudflare Pages project name, Vercel project ID/name, GitHub owner/repository, S3 bucket/prefix, Fly app name or Railway service UUID; --site remains accepted.
    #[arg(long, visible_alias = "site")]
    pub(crate) site_id: Option<String>,
    /// Request production deployments; required for GitHub Pages, S3, Fly and Railway.
    #[arg(long)]
    pub(crate) prod: bool,
    /// Overwrite the selected workflow, retaining all other files.
    #[arg(long)]
    pub(crate) force: bool,
    /// Explicitly upload provider credentials through gh after writing the workflow.
    #[arg(long, conflicts_with = "no_provision")]
    pub(crate) provision: bool,
    /// Retained spelling for the default: write local files only.
    #[arg(long, conflicts_with = "provision")]
    pub(crate) no_provision: bool,
}

#[derive(Subcommand, Debug, PartialEq, Eq)]
pub(crate) enum CiAction {
    /// Write a workflow into the Git repository containing the selected site.
    Init {
        /// github, gitlab or circle (circleci is also accepted).
        system: String,
        #[command(flatten)]
        options: Box<CiInitArgs>,
    },
    /// Dispatch an existing workflow on GitHub; does not generate or deploy locally.
    #[command(name = "run", visible_alias = "publish")]
    Run {
        #[arg(long, default_value = "docs.yml")]
        workflow: String,
        #[arg(long, default_value = "main")]
        r#ref: String,
    },
}

#[derive(Subcommand, Debug, PartialEq, Eq)]
pub(crate) enum NewTarget {
    /// Create an editable site from a bundled, local or release-catalog template.
    Site(NewSiteArgs),
    /// A native Markdown starter with zel.yaml; no Docker or Node required.
    Portable(NewPortableArgs),
    /// Generate an editable Next.js wrapper without installing dependencies.
    App(NewAppArgs),
    /// A hosted YAML/MDX content folder on its own.
    Docs(NewDocsArgs),
    /// A section file, with its required fields filled in.
    Section(NewSectionArgs),
    /// A page, and the section files it references.
    Page(NewPageArgs),
    /// A guide folder with a sidebar and an index page.
    Guide(NewGuideArgs),
    /// A repository with documentation and a product as siblings, and a
    /// pipeline that publishes the first on every push.
    Project(NewProjectArgs),
}

#[derive(Subcommand, Debug, PartialEq, Eq)]
pub(crate) enum ListTarget {
    /// Markdown and MDX presets alongside editable YAML compositions.
    Presets,
    /// Every section type.
    Sections,
    /// Every theme.
    Themes,
    /// Downloadable book/PDF font families and their supported faces.
    Fonts,
    /// Every documentation format `convert` recognises.
    Formats,
    /// Everything `build` can produce.
    Targets,
}

#[derive(clap::Args, Debug, Default, PartialEq, Eq)]
pub(crate) struct TemplateSourceArgs {
    /// HTTPS release catalog URL; omitted uses the catalog bundled in this binary.
    #[arg(long, global = true)]
    pub(crate) catalog: Option<String>,
    /// Use bundled/local templates or previously cached remote files without networking.
    #[arg(long, global = true)]
    pub(crate) offline: bool,
    /// Override the template cache directory.
    #[arg(long, global = true)]
    pub(crate) cache_dir: Option<String>,
}
#[derive(clap::Args, Debug, PartialEq, Eq)]
pub(crate) struct TemplatesArgs {
    #[command(flatten)]
    pub(crate) source: TemplateSourceArgs,
    #[command(subcommand)]
    pub(crate) action: Option<TemplateAction>,
}
#[derive(Subcommand, Debug, PartialEq, Eq)]
pub(crate) enum TemplateAction {
    /// Show an ID[@version] or ./local-template's capabilities and editable variables.
    Show { template: String },
}
#[derive(clap::Args, Debug, PartialEq, Eq)]
pub(crate) struct NewSiteArgs {
    /// New or empty destination; arbitrary folder names are supported.
    #[arg(default_value = "docs/zellij")]
    pub(crate) dir: String,
    /// Template ID[@version], or a local directory prefixed with ./ or an absolute path.
    #[arg(long, short = 't', default_value = "product-docs")]
    pub(crate) template: String,
    /// Set the template's title variable.
    #[arg(long)]
    pub(crate) name: Option<String>,
    /// Set a declared text variable, for example --set author="A. Writer". Repeatable.
    #[arg(long = "set", value_name = "KEY=VALUE")]
    pub(crate) set: Vec<String>,
    #[command(flatten)]
    pub(crate) source: TemplateSourceArgs,
}

#[derive(clap::Args, Debug, PartialEq, Eq)]
pub(crate) struct NewPortableArgs {
    #[arg(default_value = "docs/zellij")]
    pub(crate) dir: String,
    /// Site name. Defaults to the directory's name.
    #[arg(long)]
    pub(crate) name: Option<String>,
    /// One of the themes reported by `zel list themes`; defaults to cupertino.
    #[arg(long)]
    pub(crate) theme: Option<String>,
    /// Ask for the site name, theme and starter before writing.
    #[arg(long, short = 'i')]
    pub(crate) interactive: bool,
    /// Only zel.yaml and content/index.md, without the example guide or image.
    #[arg(long)]
    pub(crate) minimal: bool,
}

#[derive(clap::Args, Debug, PartialEq, Eq)]
pub(crate) struct NewDocsArgs {
    #[arg(default_value = "docs/zellij")]
    pub(crate) dir: String,

    /// The site name. Defaults to the directory's.
    #[arg(long)]
    pub(crate) name: Option<String>,

    /// One of the themes reported by `zel list themes`; defaults to paper.
    #[arg(long)]
    pub(crate) theme: Option<String>,

    /// Ask for the site name, theme, starter and optional guide before writing.
    #[arg(long, short = 'i')]
    pub(crate) interactive: bool,

    /// Also create a guide folder.
    #[arg(long)]
    pub(crate) guide: bool,

    /// Include a browsable example of every section type and local sample media.
    #[arg(long, conflicts_with = "minimal")]
    pub(crate) full: bool,

    /// site.yaml and one page, and nothing else.
    #[arg(long)]
    pub(crate) minimal: bool,

    /// Write into a directory that is not empty.
    #[arg(long)]
    pub(crate) force: bool,
}

#[derive(clap::Args, Debug, PartialEq, Eq)]
pub(crate) struct NewSectionArgs {
    /// Section type; omitted in the interactive wizard.
    pub(crate) section_type: Option<String>,
    /// Optional output filename; equivalent to --out.
    #[arg(conflicts_with = "out")]
    pub(crate) name: Option<String>,
    /// Start with a named composition; infers the section type when omitted. See zel presets.
    #[arg(long, short = 'p')]
    pub(crate) preset: Option<String>,
    /// Ask for the section type, item counts and required content before writing.
    #[arg(long, short = 'i')]
    pub(crate) interactive: bool,
    /// Set a scalar field, for example headline=Hello or tiers.0.name=Team. Repeatable.
    #[arg(long = "set", value_name = "FIELD=VALUE")]
    pub(crate) fields: Vec<String>,
    /// Replace a field with a complete JSON value, including a list or object. Repeatable.
    #[arg(long = "set-json", value_name = "FIELD=JSON")]
    pub(crate) json_fields: Vec<String>,
    /// Omit an optional object field from the new section. Repeatable.
    #[arg(long = "unset", value_name = "FIELD")]
    pub(crate) unset_fields: Vec<String>,
    /// Set a list size, for example items=3 or tiers.0.features=2. Repeatable.
    #[arg(long = "count", value_name = "FIELD=COUNT")]
    pub(crate) counts: Vec<String>,
    /// Pricing-table shortcut for --count tiers=N.
    #[arg(long)]
    pub(crate) tiers: Option<usize>,
    /// Pricing tier name, 1-based number, or none.
    #[arg(long)]
    pub(crate) highlight: Option<String>,
    #[arg(long)]
    pub(crate) out: Option<String>,
}

#[derive(clap::Args, Debug, PartialEq, Eq)]
pub(crate) struct NewPageArgs {
    /// Page name and section subfolder; required unless --interactive is used.
    #[arg(required_unless_present = "interactive")]
    pub(crate) name: Option<String>,

    /// Prompt for the page name and ordered section types not supplied by flags.
    #[arg(long, short = 'i')]
    pub(crate) interactive: bool,

    /// Comma-separated section types. Defaults to a single hero.
    #[arg(long, value_delimiter = ',')]
    pub(crate) sections: Vec<String>,

    #[arg(long)]
    pub(crate) dir: Option<SiteInput>,
}

#[derive(clap::Args, Debug, PartialEq, Eq)]
pub(crate) struct NewGuideArgs {
    pub(crate) name: String,

    #[arg(long)]
    pub(crate) title: Option<String>,

    #[arg(long)]
    pub(crate) dir: Option<SiteInput>,
}

#[derive(clap::Args, Debug, PartialEq, Eq)]
pub(crate) struct NewProjectArgs {
    pub(crate) name: String,

    /// What to put in the product folder: rust | go | java | kotlin |
    /// python | node | none.
    #[arg(long, default_value = "none")]
    pub(crate) product_lang: String,

    #[arg(long, default_value = "docs/zellij")]
    pub(crate) docs_dir: String,

    #[arg(long, default_value = "product")]
    pub(crate) product_dir: String,
}

#[derive(clap::Args, Debug, PartialEq, Eq)]
pub(crate) struct ImageRunArgs {
    pub(crate) tag: Option<String>,

    /// Only used to derive the legacy default tag when no tag was supplied.
    #[arg(skip)]
    pub(crate) site_root: Option<SiteInput>,

    #[arg(long, default_value_t = 3000)]
    pub(crate) port: u16,
}

#[derive(clap::Args, Debug, PartialEq, Eq)]
pub(crate) struct ImagePushArgs {
    pub(crate) tag: String,

    #[arg(long)]
    pub(crate) registry: Option<String>,
}

#[derive(clap::Args, Debug, PartialEq, Eq)]
pub(crate) struct ImageDockerfileArgs {
    pub(crate) dir: Option<SiteInput>,

    #[arg(long, value_enum, default_value = "next")]
    pub(crate) kind: ImageKind,
    /// Override this build: maths, diagrams, maths,diagrams, all, or none.
    #[arg(long)]
    pub(crate) features: Option<Features>,
    #[command(flatten)]
    pub(crate) overrides: BuildOverrideArgs,
}

#[derive(clap::ValueEnum, Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum ImageKind {
    Static,
    Next,
}
impl From<ImageKind> for zellij_core::delivery::ImageKind {
    fn from(kind: ImageKind) -> Self {
        match kind {
            ImageKind::Static => Self::Static,
            ImageKind::Next => Self::Next,
        }
    }
}

#[derive(clap::Args, Debug, PartialEq, Eq)]
pub(crate) struct SiteImageArgs {
    /// Site root or explicit Markdown/hosted content folder.
    pub(crate) dir: Option<SiteInput>,

    /// Image name; defaults to <site-name>-static:latest.
    #[arg(long)]
    pub(crate) tag: Option<String>,
    /// Linux image platform: linux/amd64 or linux/arm64; all publishes both (pub/ship/ci only). Overrides image.platform.
    #[arg(long)]
    pub(crate) platform: Option<ImagePlatform>,
    /// Override this build: maths, diagrams, maths,diagrams, all, or none.
    #[arg(long)]
    pub(crate) features: Option<Features>,
    #[command(flatten)]
    pub(crate) overrides: BuildOverrideArgs,
}

#[derive(clap::Args, Clone, Debug, Default, PartialEq, Eq)]
pub(crate) struct BuildOverrideArgs {
    /// Image builds only: explicit NAME=VALUE; repeat for multiple arguments. Not for secrets.
    #[arg(long = "build-arg", value_name = "NAME=VALUE")]
    pub(crate) build_args: Vec<zellij_core::build_args::BuildArg>,
    /// Hosted deployment prefix for this build; / clears the configured prefix.
    #[arg(long)]
    pub(crate) base_path: Option<zellij_core::build_overrides::BasePath>,
    /// Hosted public HTTP(S) origin for canonical URLs and sitemap metadata.
    #[arg(long)]
    pub(crate) site_url: Option<zellij_core::build_overrides::SiteUrl>,
    /// Skip the separate hosted preflight check; rendering still validates content.
    #[arg(long)]
    pub(crate) no_check: bool,
}
impl BuildOverrideArgs {
    pub(crate) fn options(&self, features: Option<Features>) -> zellij_engine::BuildOptions {
        zellij_engine::BuildOptions {
            features,
            build_args: zellij_core::build_args::normalize(&self.build_args),
            overrides: zellij_core::build_overrides::BuildOverrides {
                base_path: self.base_path.clone(),
                site_url: self.site_url.clone(),
                no_check: self.no_check,
            },
        }
    }
}

#[cfg(test)]
#[path = "args_tests.rs"]
mod tests;

#[derive(clap::Args, Debug, PartialEq, Eq)]
pub(crate) struct DeliveryArgs {
    /// Fly/Railway image kind: static (default) or next. Overrides publish.image.
    #[arg(long, value_enum)]
    pub(crate) kind: Option<ImageKind>,
    #[command(flatten)]
    pub(crate) overrides: BuildOverrideArgs,
    /// Override rendering features for this delivery: maths, diagrams, all, or none.
    #[arg(long)]
    pub(crate) features: Option<Features>,
    /// Site root; defaults to ./zel.yaml or ./docs/zellij/zel.yaml.
    pub(crate) dir: Option<SiteInput>,
    /// Explicit provider override for saved static-site deployment.
    #[arg(long)]
    pub(crate) to: Option<String>,
    /// Exact image reference for registry publication or Railway deployment.
    #[arg(long)]
    pub(crate) tag: Option<String>,
    /// Linux image platform: linux/amd64 or linux/arm64; all publishes both (pub/ship/ci only). Overrides image.platform.
    #[arg(long)]
    pub(crate) platform: Option<ImagePlatform>,
    /// Netlify site ID/domain, Cloudflare Pages project name, Vercel project ID/name, GitHub owner/repository, S3 bucket/prefix, Fly app name or Railway service UUID; overrides provider environment and publish.site.
    #[arg(long = "site-id", visible_alias = "site")]
    pub(crate) site_id: Option<String>,
    /// Update the production site; required for GitHub Pages, S3, Fly and Railway.
    #[arg(long)]
    pub(crate) prod: bool,
    /// Print the plan without tools, credentials, builds or remote requests.
    #[arg(long)]
    pub(crate) dry_run: bool,
}

/// Explicit layout keeps existing scripts compatible until a versioned default change.
#[derive(Clone, Copy, Debug, PartialEq, Eq, clap::ValueEnum)]
pub(crate) enum ImportLayout {
    Content,
    Site,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, clap::ValueEnum)]
pub(crate) enum ImportAssets {
    Copy,
    Skip,
    Link,
}

#[derive(clap::Args, Debug, PartialEq, Eq)]
pub(crate) struct ImportArgs {
    pub(crate) source: String,
    /// New or empty destination outside the source tree.
    #[arg(long)]
    pub(crate) out: String,
    /// Force a converter; required when detection is ambiguous.
    #[arg(long)]
    pub(crate) from: Option<String>,
    /// Site writes zel.yaml and content/; content preserves the legacy layout.
    #[arg(long, value_enum, default_value = "content")]
    pub(crate) layout: ImportLayout,
    /// Copy assets, link to an explicit public base URL, or skip and keep source URLs.
    #[arg(long, value_enum, default_value = "copy")]
    pub(crate) assets: ImportAssets,
    /// Existing HTTP(S) asset directory; required only with --assets link.
    #[arg(long, required_if_eq("assets", "link"))]
    pub(crate) asset_base_url: Option<String>,
    /// Validate after writing; migrate always validates. Dry-run never validates.
    #[arg(long)]
    pub(crate) validate: bool,
    /// Convert in memory and report files/warnings without writing or validating.
    #[arg(long)]
    pub(crate) dry_run: bool,
}

#[derive(clap::Args, Debug, PartialEq, Eq)]
pub(crate) struct ShipArgs {
    /// Fly/Railway image kind: static (default) or next. Overrides publish.image.
    #[arg(long, value_enum)]
    pub(crate) kind: Option<ImageKind>,
    #[command(flatten)]
    pub(crate) overrides: BuildOverrideArgs,
    /// Rendering features for this delivery only: maths, diagrams, all, or none.
    #[arg(long)]
    pub(crate) features: Option<Features>,
    pub(crate) source: String,
    /// New configured site root, outside the source tree; contains zel.yaml and content/.
    #[arg(long)]
    pub(crate) out: String,
    #[arg(long)]
    pub(crate) from: Option<String>,
    /// Copy assets, link to an explicit public base URL, or skip and keep source URLs.
    #[arg(long, value_enum, default_value = "copy")]
    pub(crate) assets: ImportAssets,
    /// Existing HTTP(S) asset directory; required only with --assets link.
    #[arg(long, required_if_eq("assets", "link"))]
    pub(crate) asset_base_url: Option<String>,
    /// Deploy through netlify, cloudflare, vercel, github-pages, s3, fly or railway.
    #[arg(long, required_unless_present = "image", conflicts_with = "image")]
    pub(crate) provider: Option<String>,
    /// Build and push this image kind instead of deploying static HTML.
    #[arg(long, value_enum, requires = "tag", conflicts_with_all = ["site_id", "prod"])]
    pub(crate) image: Option<ImageKind>,
    /// Exact registry destination for --image or --provider railway.
    #[arg(long)]
    pub(crate) tag: Option<String>,
    /// Linux image platform: linux/amd64 or linux/arm64; all publishes both (pub/ship/ci only). Overrides image.platform.
    #[arg(long)]
    pub(crate) platform: Option<ImagePlatform>,
    /// Netlify site ID/domain, Cloudflare Pages project name, Vercel project ID/name, GitHub owner/repository, S3 bucket/prefix, Fly app name or Railway service UUID; defaults to the provider environment.
    #[arg(long = "site-id", visible_alias = "site")]
    pub(crate) site_id: Option<String>,
    /// Request production publication; required for GitHub Pages, S3, Fly and Railway.
    #[arg(long)]
    pub(crate) prod: bool,
    /// Convert in memory and show delivery intent; no writes, tools or network.
    #[arg(long)]
    pub(crate) dry_run: bool,
}

#[derive(clap::Args, Clone, Debug, PartialEq, Eq)]
pub(crate) struct NewAppArgs {
    /// New or empty wrapper destination. Existing generated files are never replaced.
    #[arg(default_value = ".")]
    pub(crate) dir: String,
    /// Prompt for wrapper settings not supplied by flags.
    #[arg(long, short = 'i')]
    pub(crate) interactive: bool,
    /// Create hosted starter content at <destination>/docs/zellij.
    #[arg(long, conflicts_with = "site_root")]
    pub(crate) with_docs: bool,
    /// Filled from the global selector after command/shortcut normalization.
    #[arg(skip)]
    pub(crate) site_root: Option<SiteInput>,
    /// Built local engine override; otherwise download/cache the matching editable package.
    #[arg(long)]
    pub(crate) engine: Option<String>,
    /// Use only an already verified source cache (local --engine also works offline).
    #[arg(long)]
    pub(crate) offline: bool,
    /// Display name for the app/starter; the npm name is normalized separately.
    #[arg(long)]
    pub(crate) name: Option<String>,
    /// Dev/start port; defaults to the selected site's preview.port or 3000.
    #[arg(long, value_parser = clap::value_parser!(u16).range(1..))]
    pub(crate) port: Option<u16>,
    /// Optional engine packages: maths, diagrams, all, or none (comma-separated).
    #[arg(long, value_delimiter = ',', value_parser = ["maths", "diagrams", "all", "none"])]
    pub(crate) features: Vec<String>,
}

#[derive(clap::Args, Debug, PartialEq, Eq)]
pub(crate) struct EjectArgs {
    /// Existing hosted site; otherwise discover ./zel.yaml or ./docs/zellij/zel.yaml.
    #[arg(conflicts_with = "with_docs")]
    pub(crate) dir: Option<SiteInput>,
    /// New or empty destination for the editable wrapper and vendor/zellij engine.
    #[arg(long)]
    pub(crate) out: String,
    /// Keep the distribution's starter content at docs/zellij/content.
    #[arg(long)]
    pub(crate) with_docs: bool,
    /// Extract from this stopped container image instead of downloading sources; overrides ZELLIJ_IMAGE.
    #[arg(long)]
    pub(crate) image: Option<String>,
    /// Use only the verified source cache; incompatible with explicit image extraction.
    #[arg(long, conflicts_with = "image")]
    pub(crate) offline: bool,
}

#[derive(clap::Args, Debug, PartialEq, Eq)]
pub(crate) struct FeaturesArgs {
    /// Complete selection: maths, diagrams, maths,diagrams, all, or none.
    #[arg(value_delimiter = ',', value_parser = ["maths", "diagrams", "all", "none"], num_args = 1)]
    pub(crate) selection: Vec<String>,
    /// Filled from the global selector after command/shortcut normalization.
    #[arg(skip)]
    pub(crate) site_root: Option<SiteInput>,
}

impl Command {
    // Normalize selection into the same arguments used by existing handlers;
    // aliases, watch reloads, output protection and path rules remain shared.
    fn select_root(&mut self, root: SiteInput, flag: &str) -> Result<(), clap::Error> {
        let conflict = |message: &str| {
            Cli::command_tree().error(
                clap::error::ErrorKind::ArgumentConflict,
                message.replace("--site-root", flag),
            )
        };
        let slot = match self {
            Self::Check(CheckArgs { dir, .. })
            | Self::Doctor { dir }
            | Self::Dev { dir, .. }
            | Self::Build(BuildArgs { dir, .. })
            | Self::Serve { dir, .. }
            | Self::View(ViewArgs { dir, .. })
            | Self::Fmt { dir, .. }
            | Self::Watch { dir, .. } => dir,
            Self::Export {
                format: ExportFormat::Pdf(options),
            } => &mut options.dir,
            Self::Publish(options) | Self::Deploy { options, .. } => &mut options.dir,
            Self::New(NewTarget::Page(options)) => &mut options.dir,
            Self::New(NewTarget::Guide(options)) => &mut options.dir,
            Self::New(NewTarget::App(options)) => {
                if options.with_docs {
                    return Err(conflict("--site-root cannot be combined with --with-docs"));
                }
                &mut options.site_root
            }
            Self::Features(options) => &mut options.site_root,
            Self::Eject(options) => {
                if options.with_docs {
                    return Err(conflict("--site-root cannot be combined with --with-docs"));
                }
                &mut options.dir
            }
            Self::Image { action } => match action {
                ImageAction::Static(options) | ImageAction::Next(options) => &mut options.dir,
                ImageAction::Build { dir, .. } => dir,
                ImageAction::Dockerfile(options) => &mut options.dir,
                ImageAction::Run(options) if options.tag.is_none() => &mut options.site_root,
                ImageAction::Run(_) => {
                    return Err(conflict(
                        "--site-root cannot be combined with an explicit image tag",
                    ));
                }
                ImageAction::Push(_) => {
                    return Err(conflict(
                        "--site-root does not apply to image push; pass an image tag",
                    ));
                }
            },
            Self::Ci(options) => match &mut options.action {
                None => {
                    if options.dir.is_some() {
                        return Err(conflict(
                            "--site-root cannot be combined with a positional site argument",
                        ));
                    }
                    &mut options.options.site_root
                }
                Some(CiAction::Init { options, .. }) => &mut options.site_root,
                Some(CiAction::Run { .. }) => {
                    return Err(conflict(
                        "--site-root does not apply to workflow dispatch; use --cwd to select its repository",
                    ));
                }
            },
            _ => {
                return Err(conflict(
                    "--site-root selects an existing site and does not apply to this command; use --cwd to set the working directory",
                ));
            }
        };
        if slot.is_some() {
            return Err(conflict(
                "--site-root cannot be combined with another site/content argument",
            ));
        }
        *slot = Some(root);
        Ok(())
    }
}

#[derive(Subcommand, Debug, PartialEq, Eq)]
pub(crate) enum ExportFormat {
    /// Export a portable book through the isolated LuaLaTeX toolchain.
    Pdf(PdfArgs),
}
#[derive(clap::Args, Debug, PartialEq, Eq)]
pub(crate) struct DocumentArgs {
    /// One Markdown, MDX or markdown-prose YAML file.
    pub file: String,
    /// Output file (default: .html next to the source).
    #[arg(short, long)]
    pub out: Option<String>,
    /// Replace an existing regular output file after successful compilation.
    #[arg(long)]
    pub force: bool,
    /// Require verified local packages. Never download.
    #[arg(long)]
    pub offline: bool,
}

#[derive(clap::Args, Debug, PartialEq, Eq)]
pub(crate) struct PdfArgs {
    /// A document file or a book site root (defaults to site discovery).
    pub dir: Option<SiteInput>,
    /// Validate print compatibility without writing output or contacting a runtime.
    #[arg(long, conflicts_with = "out")]
    pub check: bool,
    /// Output file for a document, or owned output directory for a book.
    #[arg(short, long)]
    pub out: Option<String>,
    /// Allow replacement of a single document output file.
    #[arg(long, conflicts_with = "check")]
    pub force: bool,
    /// Require the verified cached PDF compiler and private runtime; never download.
    #[arg(long)]
    pub offline: bool,
}

/// Explicit CLI choice overrides configuration; absence preserves its default.
#[derive(clap::Args, Debug, Default, Clone, Copy, PartialEq, Eq)]
pub(crate) struct PdfSelection {
    /// Generate the portable book PDF using the selected --pdf-backend.
    #[arg(long, conflicts_with = "no_pdf")]
    pub pdf: bool,
    /// Build only the website, overriding pdf.enabled for this command/session.
    #[arg(long)]
    pub no_pdf: bool,
}
impl PdfSelection {
    pub fn selected(self) -> Option<bool> {
        if self.pdf {
            Some(true)
        } else if self.no_pdf {
            Some(false)
        } else {
            None
        }
    }
}

#[derive(clap::Args, Debug, PartialEq, Eq)]
pub(crate) struct CheckArgs {
    /// Site root or explicit legacy content folder; defaults to ./zel.yaml or ./docs/zellij/zel.yaml.
    pub dir: Option<SiteInput>,
    /// Override selection: native portable, or cached rich file/static validation.
    #[arg(long, value_parser = ["portable", "file", "static"])]
    pub target: Option<String>,
    /// Require a cached rich renderer; do not download one.
    #[arg(long)]
    pub offline: bool,
    /// Hosted: parse MDX and check local references. Portable always checks references.
    #[arg(long)]
    pub deep: bool,
    /// Fail when validation reports warnings.
    #[arg(long)]
    pub strict: bool,
}

#[derive(clap::Args, Debug, PartialEq, Eq)]
pub(crate) struct BuildArgs {
    /// Site root or explicit legacy content folder; defaults to ./zel.yaml or ./docs/zellij/zel.yaml.
    pub dir: Option<SiteInput>,

    #[command(flatten)]
    pub pdf: PdfSelection,

    /// Output: portable (native manual), static (rich HTTP site), file (rich double-click site), or image.
    #[arg(long)]
    pub target: Option<String>,

    /// Build without downloads; enabled cached tools must already be installed.
    #[arg(long)]
    pub offline: bool,

    #[arg(long)]
    pub out: Option<String>,

    /// Image tag. `--target image` only.
    #[arg(long)]
    pub tag: Option<String>,
    /// Linux image platform: linux/amd64 or linux/arm64; all publishes both (pub/ship/ci only). Overrides image.platform.
    #[arg(long)]
    pub platform: Option<ImagePlatform>,
    /// Override this build: maths, diagrams, maths,diagrams, all, or none.
    #[arg(long)]
    pub features: Option<Features>,

    #[command(flatten)]
    pub overrides: BuildOverrideArgs,

    /// Portable site name: overrides zel.yaml, then defaults to the source folder name.
    #[arg(long)]
    pub name: Option<String>,

    /// Portable theme: overrides zel.yaml, then defaults to cupertino; see `zel list themes`.
    #[arg(long)]
    pub theme: Option<String>,
}

#[derive(clap::Args, Debug, PartialEq, Eq)]
pub(crate) struct ViewArgs {
    /// Site root or explicit legacy content folder; defaults to ./zel.yaml or ./docs/zellij/zel.yaml.
    pub dir: Option<SiteInput>,
    /// Override selection: native portable, or cached rich file/static export.
    #[arg(long, value_parser = ["portable", "file", "static"])]
    pub target: Option<String>,
    /// Preview without downloads; enabled cached tools must already be installed.
    #[arg(long)]
    pub offline: bool,
    #[arg(long)]
    pub out: Option<String>,
    /// Portable site name; hosted sites use content/site.yaml.
    #[arg(long)]
    pub name: Option<String>,
    /// Portable theme; hosted sites use content/site.yaml.
    #[arg(long)]
    pub theme: Option<String>,
    /// Override every preview build: maths, diagrams, maths,diagrams, all, or none.
    #[arg(long)]
    pub features: Option<Features>,
    /// Local port; use 0 to choose an available port.
    #[arg(long)]
    pub port: Option<u16>,
    /// Print the URL without launching a browser.
    #[arg(long, conflicts_with = "browser")]
    pub no_open: bool,
    /// Browser executable to launch with the URL as its sole argument.
    #[arg(long)]
    pub browser: Option<String>,
    /// Rebuild on source edits and reload the HTTP preview after success.
    #[arg(long)]
    pub watch: bool,
    #[command(flatten)]
    pub pdf: PdfSelection,
}

impl Shortcut {
    fn validate(&self) -> Result<(), clap::Error> {
        let message = match self {
            Self::BuildPdf(args) if args.pdf.no_pdf => Some(
                "zel bp includes --pdf and cannot be combined with --no-pdf; use zel build for a web-only build",
            ),
            Self::BuildStatic(args)
                if args
                    .target
                    .as_deref()
                    .is_some_and(|target| target != "static") =>
            {
                Some("zel bs selects --target static; use zel build for another target")
            }
            _ => None,
        };
        match message {
            Some(message) => {
                Err(Cli::command_tree().error(clap::error::ErrorKind::ArgumentConflict, message))
            }
            None => Ok(()),
        }
    }
}
