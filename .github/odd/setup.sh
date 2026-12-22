#!/usr/bin/env bash
# Run once from Google Cloud Shell as a project administrator, before pushing.
set -euo pipefail
project=graycloaks-campaign-corner
number=367365603870
pool=odd-actions
provider=github
account=odd-deployer
sa="$account@$project.iam.gserviceaccount.com"
member="serviceAccount:$sa"
repo=bkurtisadams/graycloak-platform
repo_id=1232469325
owner_id=154933981
cloud(){ gcloud --project="$project" --quiet "$@"; }
stop(){ echo "$*" >&2; exit 1; }
[[ "$(cloud projects describe "$project" --format='value(projectNumber)')" == "$number" ]] || stop 'Wrong Google Cloud project number.'
curl -fsSL "https://api.github.com/repos/$repo" | jq -e ".id == $repo_id and .owner.id == $owner_id and .default_branch == \"main\"" >/dev/null || stop 'Check the GitHub repository ID, owner and default branch.'
info="$(cloud functions describe oddWorld --gen2 --region=us-central1 --format=json)"
runtime="$(jq -er '.serviceConfig.serviceAccountEmail' <<<"$info")"
build="$(jq -r '.buildConfig.serviceAccount // empty' <<<"$info")"
if [[ -z "$build" ]]; then build="$(cloud builds get-default-service-account --region=us-central1)"; fi
build=${build##*/}
# firebase-tools 16.0.1 also checks App Engine's default identity before deploy.
accounts=("$runtime" "$build" "$project@appspot.gserviceaccount.com")
for email in "${accounts[@]}"; do
  case "$email" in
    "$number@cloudbuild.gserviceaccount.com") continue ;; # legacy Google-owned build account
    "$number-compute@developer.gserviceaccount.com"|*@"$project.iam.gserviceaccount.com"|"$project@appspot.gserviceaccount.com") ;;
    *) stop "Unexpected identity $email. Check the build and runtime accounts manually." ;;
  esac
  cloud iam service-accounts describe "$email" >/dev/null
done
roles=(cloudfunctions.developer firebase.viewer run.viewer serviceusage.serviceUsageConsumer)
echo "Project $project. Dedicated GitHub deployer $sa"
echo "Project roles: ${roles[*]}"
echo "Service Account User on the following existing user-managed identities"
printf '  %s\n' "${accounts[@]}" | sort -u
echo "These permissions can deploy functions across this project and act as the listed accounts."
echo "Only $repo on main, static.yml, environment odd-production can use the new GitHub trust."
echo "The workflow targets only functions:odd. Review the scripts and protect main."
read -r -p "Type the project ID to authorize setup: " confirm
[[ "$confirm" == "$project" ]] || stop 'Stopped before making changes.'
cloud services enable iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com
poolctl(){ cloud iam workload-identity-pools "$@"; }
if ! poolctl describe "$pool" --location=global >/dev/null 2>&1; then
  poolctl create "$pool" --location=global --display-name="ODD GitHub Actions"
fi
[[ "$(poolctl describe "$pool" --location=global --format='value(displayName)')" == "ODD GitHub Actions" ]] || stop 'Existing pool has another purpose.'
existing="$(poolctl providers list --workload-identity-pool="$pool" --location=global --format='value(name)')"
[[ -z "$existing" || "$existing" == github || "$existing" == */providers/github && "$existing" != *$'\n'* ]] || stop 'Unexpected providers in the dedicated pool.'
condition="assertion.repository_id=='$repo_id' && assertion.repository_owner_id=='$owner_id' && assertion.ref=='refs/heads/main' && assertion.workflow_ref=='$repo/.github/workflows/static.yml@refs/heads/main' && assertion.environment=='odd-production' && assertion.event_name in ['push','workflow_dispatch']"
mapping="google.subject=assertion.sub,attribute.repository_id=assertion.repository_id"
verb=create-oidc
if [[ -n "$existing" ]];then verb=update-oidc;fi
poolctl providers "$verb" "$provider" --location=global --workload-identity-pool="$pool" \
  --issuer-uri=https://token.actions.githubusercontent.com --attribute-mapping="$mapping" --attribute-condition="$condition"
if ! cloud iam service-accounts describe "$sa" >/dev/null 2>&1; then
  cloud iam service-accounts create "$account" --display-name="ODD deployment from GitHub"
  sleep 12
fi
[[ "$(cloud iam service-accounts describe "$sa" --format='value(displayName)')" == "ODD deployment from GitHub" ]] || stop 'Existing service account has another purpose.'
for role in "${roles[@]}";do
  cloud projects add-iam-policy-binding "$project" --member="$member" --role="roles/$role" --condition=None >/dev/null
done
for email in $(printf '%s\n' "${accounts[@]}" | sort -u);do
  [[ "$email" == "$number@cloudbuild.gserviceaccount.com" ]] && continue
  cloud iam service-accounts add-iam-policy-binding "$email" --role=roles/iam.serviceAccountUser --member="$member" --condition=None >/dev/null
done
cloud iam service-accounts add-iam-policy-binding "$sa" --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$number/locations/global/workloadIdentityPools/$pool/attribute.repository_id/$repo_id" --condition=None >/dev/null
echo "Setup finished. Allow five minutes for IAM, then push the patch to main."
