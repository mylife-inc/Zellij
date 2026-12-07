//! Resolve local site/repository settings, then write one reviewable workflow.
use crate::args::CiInitArgs;
use camino::{Utf8Path, Utf8PathBuf};
use std::{
    io::Write,
    process::{Command, Stdio},
};
use zellij_core::{
    Error, Result,
    delivery::{DeliveryPlan, Provider, PublishSettings},
    files,
};
use zellij_core::{ci::System, site::SiteInput};
use zellij_scaffold::pipeline::{self, CiOptions, Publish};

fn invalid(message: &str) -> Error {
    Error::InvalidArgument(message.into())
}
fn repository(root: &Utf8Path) -> Result<Utf8PathBuf> {
    let output = Command::new("git")
        .args(["-C", root.as_str(), "rev-parse", "--show-toplevel"])
        .output()
        .map_err(|_| invalid("zel ci requires Git to locate the repository containing the site"))?;
    if !output.status.success() {
        return Err(invalid(
            "zel ci requires a site inside a Git working tree; initialize or select the intended repository first",
        ));
    }
    let path =
        String::from_utf8(output.stdout).map_err(|_| invalid("repository path must be UTF-8"))?;
    Ok(Utf8Path::new(path.trim_end_matches(['\r', '\n'])).canonicalize_utf8()?)
}

pub(crate) fn generate(
    system: Option<&str>,
    dir: Option<&SiteInput>,
    args: &CiInitArgs,
) -> Result<()> {
    let explicit = system.map(str::parse::<System>).transpose()?;
    let flag = args
        .system
        .as_deref()
        .map(str::parse::<System>)
        .transpose()?;
    if explicit.zip(flag).is_some_and(|(a, b)| a != b) {
        return Err(invalid("ci init and --system select different CI services"));
    }
    let (site, _) = crate::images::selection(dir.or(args.site_root.as_ref()))?;
    let repo = repository(&site.root)?;
    let relative = site
        .root
        .strip_prefix(&repo)
        .map_err(|_| invalid("site must be contained in its Git working tree"))?;
    let relative = if relative.as_str().is_empty() {
        ".".into()
    } else {
        relative.iter().collect::<Vec<_>>().join("/")
    };
    let mut settings = site.ci.clone();
    settings.system = explicit.or(flag).unwrap_or(settings.system);
    let system = settings.system;
    if system != System::Github && args.provision {
        return Err(invalid(
            "--provision is GitHub-only; configure protected GitLab variables or a restricted CircleCI context yourself. No workflow was written.",
        ));
    }
    settings.production |= args.prod;
    let version = args
        .zel_version
        .as_deref()
        .or(settings.zel_version.as_deref())
        .unwrap_or(env!("CARGO_PKG_VERSION"));
    let version = zellij_core::ci::version_pin(version).map_err(|error| invalid(&format!("CI needs a pinned compatible release (0.2.0 or later). Set ci.zel-version or pass --zel-version, for example 0.2.0-rc.1. This binary reports {}. Generation prepares a file but does not publish or verify release availability. {error}", env!("CARGO_PKG_VERSION"))))?;
    if let Some(edition) = site
        .portable
        .get("book")
        .and_then(|book| book.get("edition"))
    {
        let _: zellij_core::book::Edition = serde_yaml_ng::from_value(edition.clone())
            .map_err(|e| invalid(&format!("book.edition: {e}")))?;
        let pinned = semver::Version::parse(version.trim_start_matches('v'))
            .map_err(|_| invalid("book.edition requires an exact semantic CLI version"))?;
        if pinned < semver::Version::parse("0.2.0-rc.8").expect("edition release") {
            return Err(invalid(
                "book.edition requires CLI/engine 0.2.0-rc.8 or later; choose a compatible --zel-version (no workflow was written)",
            ));
        }
    }
    let has_typography = site
        .portable
        .get("book")
        .and_then(|book| book.get("typography"))
        .is_some();
    let new_print_fonts = site.pdf.style.as_ref().is_some_and(|style| {
        style.code_font.is_some()
            || [style.body_font, style.title_font]
                .into_iter()
                .flatten()
                .any(|font| font.download().is_some())
    });
    if (has_typography || new_print_fonts)
        && semver::Version::parse(version.trim_start_matches('v')).expect("validated version")
            < semver::Version::parse("0.2.0-rc.29").expect("downloaded font release")
    {
        return Err(invalid(
            "book.typography and expanded PDF fonts require CLI/engine 0.2.0-rc.29 or later; choose a compatible --zel-version (no workflow was written; generation does not verify release availability)",
        ));
    }
    if site.pdf.style.is_some() {
        let pinned = semver::Version::parse(version.trim_start_matches('v'))
            .map_err(|_| invalid("pdf.style requires an exact semantic CLI version"))?;
        if pinned < semver::Version::parse("0.2.0-rc.10").expect("print style release") {
            return Err(invalid(
                "pdf.style requires CLI 0.2.0-rc.10 or later; choose a compatible --zel-version (no workflow was written)",
            ));
        }
    }
    if site.pdf.enabled
        && site
            .portable
            .get("book")
            .and_then(|b| b.get("language"))
            .and_then(|l| l.as_str())
            .is_some_and(|l| !l.split('-').next().unwrap_or("").eq_ignore_ascii_case("en"))
        && semver::Version::parse(version.trim_start_matches('v')).expect("validated version")
            < semver::Version::parse("0.2.0-rc.10").expect("multilingual print release")
    {
        return Err(invalid(
            "multilingual PDF requires CLI 0.2.0-rc.10 or later; choose a compatible --zel-version (no workflow was written)",
        ));
    }
    let provider = Provider::selected(&site, args.deploy.as_deref(), None)?;
    let environment_site = provider
        .and_then(|p| std::env::var(p.site_environment()).ok())
        .filter(|s| !s.trim().is_empty());
    let publish = match (args.deploy.as_deref(), args.target.as_deref()) {
        (None, Some("static")) => Publish::Nothing,
        (None, Some("image")) if system != System::Github => Publish::Image {
            kind: zellij_core::delivery::ImageKind::Next,
            tag: site.image.as_ref().and_then(|image| image.name.clone()).ok_or_else(|| invalid("GitLab/CircleCI image publication requires image.name with an explicit registry/repository:tag"))?,
        },
        (None, Some("image")) => Publish::LegacyImage,
        (_, None) if provider.is_some() => {
            let provider = provider.expect("selected provider");
            provider.require_production(settings.production)?;
            let saved = match &site.publish {
                Some(PublishSettings::Deploy {
                    provider: saved,
                    site,
                    ..
                }) if *saved == provider => site.as_deref(),
                _ => None,
            };
            let site_id = args
                .site_id
                .as_deref()
                .or(environment_site.as_deref())
                .or(saved);
            if let Some(id) = site_id {
                provider.validate_site(id)?;
            }
            match provider {
                Provider::Railway => {
                    let tag = site.image.as_ref().and_then(|i| i.name.as_deref()).ok_or_else(|| invalid("Railway CI requires image.name with an explicit registry/repository:tag"))?;
                    zellij_core::delivery::railway_image_repository(tag)?;
                    Publish::Railway {
                        service: site_id.map(str::to_owned),
                        tag: tag.into(),
                        kind: args
                            .kind
                            .map(Into::into)
                            .or(match &site.publish {
                                Some(PublishSettings::Deploy {
                                    provider: Provider::Railway,
                                    image,
                                    ..
                                }) => *image,
                                _ => None,
                            })
                            .unwrap_or(zellij_core::delivery::ImageKind::Static),
                    }
                }
                Provider::Fly => Publish::Fly {
                    app: site_id.map(str::to_owned),
                    kind: args
                        .kind
                        .map(Into::into)
                        .or(match &site.publish {
                            Some(PublishSettings::Deploy {
                                provider: Provider::Fly,
                                image,
                                ..
                            }) => *image,
                            _ => None,
                        })
                        .unwrap_or(zellij_core::delivery::ImageKind::Static),
                },
                Provider::Netlify => Publish::Netlify {
                    site_id: site_id.map(str::to_owned),
                },
                Provider::S3 => Publish::S3 {
                    destination: site_id.map(str::to_owned),
                },
                Provider::GithubPages => Publish::GithubPages {
                    repository: site_id.map(str::to_owned),
                },
                Provider::Vercel => Publish::Vercel {
                    project: site_id.map(str::to_owned),
                },
                Provider::Cloudflare => Publish::Cloudflare {
                    project: site_id.map(str::to_owned),
                },
            }
        }
        (None, None) if matches!(site.publish, Some(PublishSettings::Push { .. })) => {
            let DeliveryPlan::Push(plan) =
                DeliveryPlan::resolve(&site, None, None, None, None, None, false)?
            else {
                unreachable!()
            };
            Publish::Image {
                kind: plan.kind,
                tag: plan.tag,
            }
        }
        (None, None) => Publish::Nothing,
        _ => return Err(invalid("conflicting CI delivery options")),
    };
    let deployment_provider = match publish {
        Publish::Netlify { .. } => Some(Provider::Netlify),
        Publish::Cloudflare { .. } => Some(Provider::Cloudflare),
        Publish::Vercel { .. } => Some(Provider::Vercel),
        Publish::GithubPages { .. } => Some(Provider::GithubPages),
        Publish::S3 { .. } => Some(Provider::S3),
        Publish::Fly { .. } => Some(Provider::Fly),
        Publish::Railway { .. } => Some(Provider::Railway),
        _ => None,
    };
    if deployment_provider.is_none()
        && (args.site_id.is_some() || settings.production || args.provision)
    {
        return Err(invalid(
            "--site-id, production and --provision require static-site CI delivery",
        ));
    }
    if args.kind.is_some() && !matches!(publish, Publish::Fly { .. } | Publish::Railway { .. }) {
        return Err(invalid(
            "--kind is only supported for Fly/Railway deployment",
        ));
    }
    let image_delivery = matches!(
        publish,
        Publish::Image { .. }
            | Publish::LegacyImage
            | Publish::Fly { .. }
            | Publish::Railway { .. }
    );
    if args.platform.is_some() && !image_delivery {
        return Err(invalid("--platform requires image CI delivery"));
    }
    let platform = if matches!(publish, Publish::Fly { .. } | Publish::Railway { .. }) {
        if args
            .platform
            .is_some_and(|p| p != zellij_core::delivery::ImagePlatform::Amd64)
        {
            return Err(invalid("Fly/Railway images require linux/amd64"));
        }
        Some(zellij_core::delivery::ImagePlatform::Amd64)
    } else if image_delivery {
        args.platform
            .or(site.image.as_ref().and_then(|image| image.platform))
    } else {
        None
    };
    let build = args.overrides.options(args.features);
    if !image_delivery {
        build.require_no_image_args()?;
    }
    if site.renderer == zellij_core::site::Renderer::Portable
        && !matches!(
            publish,
            Publish::Image {
                kind: zellij_core::delivery::ImageKind::Next,
                ..
            } | Publish::Fly {
                kind: zellij_core::delivery::ImageKind::Next,
                ..
            } | Publish::Railway {
                kind: zellij_core::delivery::ImageKind::Next,
                ..
            } | Publish::LegacyImage
        )
    {
        crate::images::require_native_options(&build)?;
    }
    let path = Utf8PathBuf::from(system.path(&settings.workflow));
    let options = CiOptions {
        renderer: site.renderer,
        pdf: site.pdf_configured.then_some(site.pdf.enabled),
        config: if site.input.explicit_config() {
            Some(
                site.config_path
                    .strip_prefix(&repo)
                    .map_err(|_| invalid("configuration must be inside its Git working tree"))?
                    .iter()
                    .collect::<Vec<_>>()
                    .join("/"),
            )
        } else {
            None
        },
        site_root: relative,
        platform,
        features: args.features,
        overrides: build.overrides,
        build_args: build.build_args,
        settings,
        version,
        publish,
    };
    let yaml = match system {
        System::Github => pipeline::github(&options),
        System::Gitlab => pipeline::gitlab(&options),
        System::Circle => pipeline::circle(&options),
    }?;
    files::contained_path(&repo, &path)?;
    files::preflight(&repo, &[&path], args.force)?;
    // Token validation before the write, remote mutation only after it. Never
    // infer provisioning from a token merely existing in the environment.
    let mut credentials = Vec::new();
    if args.provision {
        let provider = deployment_provider.expect("validated deployment");
        for &name in provider.credential_environments() {
            let value = std::env::var(name)
                .ok()
                .filter(|t| {
                    if provider == Provider::Fly {
                        crate::fly::token(t).is_ok()
                    } else {
                        !t.is_empty() && t.bytes().all(|b| b.is_ascii_graphic())
                    }
                })
                .ok_or_else(|| {
                    invalid(&format!(
                        "--provision requires {name} in the environment; no workflow was written"
                    ))
                })?;
            credentials.push((name, value));
        }
        if provider == Provider::S3 {
            match std::env::var("AWS_SESSION_TOKEN") {
                Ok(value) if !value.is_empty() => {
                    if !value.bytes().all(|b| b.is_ascii_graphic()) {
                        return Err(invalid(
                            "invalid AWS_SESSION_TOKEN; no workflow was written",
                        ));
                    }
                    credentials.push(("AWS_SESSION_TOKEN", value));
                }
                Err(std::env::VarError::NotUnicode(_)) => {
                    return Err(invalid(
                        "invalid AWS_SESSION_TOKEN; no workflow was written",
                    ));
                }
                _ => {}
            }
            crate::s3::validate_credentials(
                &credentials[0].1,
                &credentials[1].1,
                credentials
                    .iter()
                    .find(|(name, _)| *name == "AWS_SESSION_TOKEN")
                    .map(|(_, v)| v.as_str()),
            )?;
        }
    }
    files::write_files(&repo, &[(&path, yaml)], args.force)?;
    zellij_core::statusln!("✓ {}", repo.join(&path));
    zellij_core::statusln!(
        "  Uses {}; release availability was not checked.",
        options.version
    );
    zellij_core::statusln!(
        "  Review and commit the workflow after that compatible release is published."
    );
    if system != System::Github {
        zellij_core::statusln!(
            "  Standalone configuration: review before enabling. Custom paths must be selected in your CI project settings."
        );
        match system {
            System::Gitlab => zellij_core::statusln!(
                "  Publication requires protected refs and protected variables scoped to the generated zellij/... environment. Keep protected-variable access disabled for merge requests."
            ),
            System::Circle => zellij_core::statusln!(
                "  Put publication credentials in the restricted {} context, never project-wide environment variables. Configure allowed project/ref restrictions in CircleCI.",
                options
                    .settings
                    .publish_context
                    .as_deref()
                    .unwrap_or("zellij-publish")
            ),
            System::Github => unreachable!(),
        }
        if !options.settings.schedules.is_empty() {
            zellij_core::statusln!(
                "  Create schedule triggers separately for branch {} (requested UTC cron: {}). The file accepts schedule events but does not create schedules.",
                options.settings.branch,
                options.settings.schedules.join("; ")
            );
        }
        zellij_core::statusln!(
            "  See the CI documentation for runner requirements and provider credential names. ci run and --provision remain GitHub-only."
        );
        return Ok(());
    }
    if args.provision {
        for (name, value) in credentials {
            provision(&repo, name, &value)?;
        }
    } else if let Some(provider) = deployment_provider {
        let names = provider.credential_environments().join(", ");
        zellij_core::statusln!(
            "  Set repository secrets {names}, or re-run with --force --provision to upload them from the environment."
        );
    }
    if deployment_provider == Some(Provider::Cloudflare) {
        zellij_core::statusln!(
            "  Set repository variable CLOUDFLARE_ACCOUNT_ID (the same-named secret is also accepted)."
        );
    }
    if deployment_provider == Some(Provider::Vercel) {
        zellij_core::statusln!(
            "  For a team project, set repository variable VERCEL_TEAM_ID (the same-named secret is also accepted)."
        );
    }
    if deployment_provider == Some(Provider::Railway) {
        zellij_core::statusln!(
            "Set RAILWAY_PROJECT_ID, RAILWAY_ENVIRONMENT_ID and (unless saved) RAILWAY_SERVICE_ID as repository variables. RAILWAY_TOKEN must be a project token for that environment. GHCR uses GITHUB_TOKEN; other registries need REGISTRY_USERNAME/REGISTRY_PASSWORD. Railway must be able to pull the image separately (public image or existing private registry credentials)."
        );
    }
    if deployment_provider == Some(Provider::Fly) {
        zellij_core::statusln!(
            "Set FLY_ORG to the expected organization slug and FLY_APP if the workflow has no saved app. Publication signs in to registry.fly.io using FLY_API_TOKEN; PR jobs have no credentials."
        );
    }
    if deployment_provider == Some(Provider::S3) {
        zellij_core::statusln!(
            "  Set repository variables AWS_REGION and S3_EXPECTED_BUCKET_OWNER; optional temporary credentials also require the AWS_SESSION_TOKEN secret. Configure the bucket website with index.html first."
        );
    }
    if deployment_provider == Some(Provider::GithubPages) {
        zellij_core::statusln!(
            "  Use a dedicated GITHUB_PAGES_TOKEN with Contents and Pages write access; the built-in GITHUB_TOKEN is not selected. Configure Pages to deploy gh-pages / (root) first."
        );
    }
    match options.publish {
        Publish::S3 { destination: None } => zellij_core::statusln!(
            "  Set repository variable S3_DESTINATION (bucket or bucket/prefix)."
        ),
        Publish::GithubPages { repository: None } => zellij_core::statusln!(
            "  Set repository variable GITHUB_PAGES_REPOSITORY (owner/repository; the same-named secret is also accepted)."
        ),
        Publish::Vercel { project: None } => zellij_core::statusln!(
            "  Set repository variable VERCEL_PROJECT_ID (the same-named secret is also accepted)."
        ),
        Publish::Cloudflare { project: None } => zellij_core::statusln!(
            "  Set repository variable CLOUDFLARE_PAGES_PROJECT_NAME (the same-named secret is also accepted)."
        ),
        Publish::Netlify { site_id: None } => zellij_core::statusln!(
            "  Set repository variable NETLIFY_SITE_ID (the same-named secret is also accepted)."
        ),
        Publish::Image { tag, .. } if !tag.starts_with("ghcr.io/") => zellij_core::statusln!(
            "  Set repository secrets REGISTRY_USERNAME and REGISTRY_PASSWORD for the selected registry."
        ),
        _ => {}
    }
    Ok(())
}
fn provision(repo: &Utf8Path, name: &str, token: &str) -> Result<()> {
    let operation = (|| -> std::io::Result<bool> {
        let mut child = Command::new("gh")
            .current_dir(repo)
            .args(["secret", "set", name])
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()?;
        let written = child
            .stdin
            .take()
            .expect("piped stdin")
            .write_all(token.as_bytes());
        let status = child.wait()?;
        written?;
        Ok(status.success())
    })();
    if !matches!(operation, Ok(true)) {
        return Err(std::io::Error::other(
            format!("workflow written, but gh could not confirm {name} provisioning; check GitHub CLI installation, login and repository secret permissions. The remote result may be uncertain; inspect repository secrets before retrying. No deployment was started."),
        ).into());
    }
    zellij_core::statusln!("  {name} uploaded to repository secrets; no deployment started.");
    Ok(())
}
