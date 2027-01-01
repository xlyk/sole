# SOLE · Pier 07 for iPhone and iPad

The included Xcode project contains the **full native Godot 4.7.2 game**, its iOS libraries and its offline art, sounds and lessons. The device target is ARM64, iOS 16.0 or newer. The project uses both landscape orientations. The proposed test version is 0.8.0, build 8.

**Choose your path**

- With a Mac and an iPhone, you can try a local build today with a free Apple Account. Follow the next section.
- For TestFlight, use a paid Apple Developer Program membership. The enrollment and signing checklist below works even if you have no Mac. A GitHub-hosted Mac can compile, sign and upload the build once the repository and credentials are ready.

This download is an **unsigned project**. Copying it to the iPhone will not install SOLE. There is no upload or invitation yet. This Linux workspace prepared the Xcode project and checked its structure and binaries. A macOS build and physical-device test are still required.

## Try it on a phone with Xcode

1. On a Mac, install a current Xcode that supports your device's iOS version. Open it once and install the iOS platform components. Unzip the entire download in a writable local folder, keeping `SOLE.pck`, the two XCFrameworks and the other files together.
2. In **Xcode → Settings → Accounts**, add your Apple Account. Connect the unlocked iPhone, trust the Mac and pair it. Turn on [Developer Mode](https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device/) in **Settings → Privacy & Security** if requested. Restart the phone and confirm. This step applies to local development. TestFlight handles installation separately.
3. Open **SOLE.xcodeproj**, select the **SOLE** app target, then **Signing & Capabilities**. Enable automatic signing and select your team. For a free Personal Team use your own unique test ID, such as `com.yourname.sole.local` with your own prefix, to keep the production ID available for paid enrollment. Use the registered production ID for TestFlight.
4. Select the **SOLE** scheme and the connected physical device as the destination. Press **⌘R**. If prompted on the phone, trust the developer profile in Settings. The template contains ARM64 code for devices. Its simulator library contains only x86-64, so use a physical iPhone or iPad for Apple silicon testing. A normal ARM64 simulator build needs a matching simulator library.
5. Open **Practice → First ollie** and use two thumbs. Check that a photo from **Explore pier** appears in **Files → On My iPhone → SOLE → Photos**. Use Files to share it. Free [Personal Team profiles](https://developer.apple.com/support/compare-memberships/) expire after seven days. Build again to refresh the install.

**A paid member with a Mac can also upload manually.** Complete steps 1 and 2 below, choose the paid team and a unique build number, select a generic iOS device and use **Product → Archive**. In Organizer choose **Distribute App → App Store Connect** and follow Apple's [distribution instructions](https://developer.apple.com/documentation/xcode/distributing-your-app-for-beta-testing-and-releases/). Then continue with step 6. Steps 3–5 cover the proposed GitHub Actions route.

## Before configuring GitHub Actions

**Keep private material out of chat, source control, issues, logs, screenshots and build artifacts.** Give identity documents, payment details, passwords and two-factor codes only to the appropriate provider. Store signing credentials in a protected GitHub environment and keep an encrypted backup.

## 1. Enroll as the future seller

- [ ] Open [Apple Developer Program enrollment](https://developer.apple.com/programs/enroll/). Use an Apple Account you control with two-factor authentication. You must be of legal age in your region.
- [ ] For an individual or sole proprietor, enter your legal name, email, phone and physical address. Apple will show your personal legal name as the App Store seller. Have photo ID available for [identity verification](https://developer.apple.com/help/account/membership/identity-verification/).
- [ ] For a company seller name, enroll an eligible legal entity. Have authority to sign for it, a D‑U‑N‑S number for the entity, a work email on its domain and a working public company website. [Look up a D‑U‑N‑S number](https://developer.apple.com/support/D-U-N-S/).
- [ ] Accept Apple's license terms and complete the purchase. U.S. membership is $99 per year. Regional prices vary. Wait for membership activation, then review any pending agreements in [App Store Connect](https://appstoreconnect.apple.com/) under **Business**.
- [ ] In [Apple Developer → Membership details](https://developer.apple.com/account/), locate your [10-character Team ID](https://developer.apple.com/help/glossary/team-id/). Save it for step 5.
- [ ] As Account Holder, open **App Store Connect → Users and Access → Integrations → App Store Connect API**. If prompted, choose **Request Access**, accept the terms and submit. Apple reviews requests. Start this early. [Apple API access instructions](https://developer.apple.com/help/app-store-connect/get-started/app-store-connect-api/).

## 2. Register SOLE once

Use existing matching records if you have them. These suggested values are subject to availability.

| Field | Suggested value |
|---|---|
| App name | SOLE Pier 07 |
| Platform | iOS |
| Primary language | English (U.S.) |
| Explicit bundle ID | `io.github.xlyk.sole` |
| Internal SKU | `SOLE-PIER07-IOS` |
| Version | `0.8.0` |
| First test group | SOLE Internal |

- [ ] In [Apple Developer → Identifiers](https://developer.apple.com/account/resources/identifiers/list), select **+ → App IDs → App → Explicit**. Register the bundle ID. Leave extra capabilities off for the first offline build. [Apple's App ID instructions](https://developer.apple.com/help/account/identifiers/register-an-app-id/).
- [ ] In [App Store Connect → Apps](https://appstoreconnect.apple.com/apps), choose **+ → New App**. Enter the values above, select the registered bundle ID, choose who can access the app, and click **Create**. Copy the exact accepted name and bundle ID. The SKU is fixed at creation and the bundle ID becomes fixed after the first build upload. [App record setup](https://developer.apple.com/help/app-store-connect/create-an-app-record/add-a-new-app/) and [field definitions](https://developer.apple.com/help/app-store-connect/reference/app-information/app-information/).

## 3. Create a dedicated upload key

- [ ] In **Users and Access → Integrations → App Store Connect API → Team Keys**, select **Generate API Key** or **+**. Name it **SOLE GitHub Upload**. Choose **Developer** access for the proposed upload job. This role can [upload builds](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/). You will manage testers in App Store Connect.
- [ ] Save the **Key ID**, **Issuer ID** and matching **AuthKey_KEYID.p8** file. The private key is downloadable once. Store it securely. A team key has its role across all apps on your Apple team. If you need strict separation from other apps, discuss that before creating it. [Apple key permissions](https://developer.apple.com/help/app-store-connect/get-started/app-store-connect-api/) and [identifier locations](https://developer.apple.com/documentation/appstoreconnectapi/generating-tokens-for-api-requests).

The upload key authenticates the submission. The following certificate signs the app itself.

## 4. Prepare the signing certificate and profile

If you already have a valid **Apple Distribution** identity exported as a password-protected `.p12` with its private key, reuse it. Check that the profile covers this app and certificate. A downloaded `.cer` alone is insufficient. Avoid revoking certificates used by other apps.

### With a Mac

Use Keychain Access to [create a certificate signing request](https://developer.apple.com/help/account/certificates/create-a-certificate-signing-request/). In the developer portal create an Apple Distribution certificate from the request. Install the downloaded certificate in the same login keychain. In **My Certificates** expand it to verify it has a private key. Export the identity with its private key as a password-protected `sole.p12` and follow item 4 below for the profile.

### Without a Mac

Use a new private folder **outside any repository** on your trusted computer. The examples use Bash with OpenSSL 3. On Windows you can use Git Bash with OpenSSL installed. Apple documents a [Keychain Access workflow](https://developer.apple.com/help/account/certificates/create-a-certificate-signing-request/) for Mac. The commands below are a separate [OpenSSL approach](https://docs.openssl.org/3.0/man1/openssl-req/).

1. In that folder, run the following once. Choose a strong private-key passphrase at the prompt. Enter your name for Common Name and your email when asked. Leave the optional challenge password blank.

```sh
umask 077
openssl req -new -newkey rsa:2048 -sha256 \
  -keyout sole-signing.key -out sole.certSigningRequest
openssl req -in sole.certSigningRequest -noout -verify
```

2. As Account Holder or Admin, open [Apple Developer → Certificates](https://developer.apple.com/account/resources/certificates/list). Choose **+ → Apple Distribution**, upload only `sole.certSigningRequest` and download the certificate. Save it as `distribution.cer` in that folder. Keep `sole-signing.key` on your computer. [Apple certificate types](https://developer.apple.com/help/account/certificates/certificates-overview/).
3. Convert the Apple certificate and combine it with its original key. Enter the key passphrase when asked, then choose and save a separate strong **export password** for the .p12. The last command checks the export without printing private keys. [OpenSSL PKCS#12 documentation](https://docs.openssl.org/3.0/man1/openssl-pkcs12/).

```sh
openssl x509 -inform DER -in distribution.cer -out distribution.pem
openssl pkcs12 -export -inkey sole-signing.key \
  -in distribution.pem -out sole.p12
openssl pkcs12 -in sole.p12 -noout
```

4. Open [Apple Developer → Profiles](https://developer.apple.com/account/resources/profiles/list). Choose **+ → Distribution → App Store Connect**. Select SOLE's explicit App ID and the matching distribution certificate. Name the profile **SOLE App Store**, generate it and save it as `sole.mobileprovision`. TestFlight does not need a list of iPhone device IDs. [Apple's profile instructions](https://developer.apple.com/help/account/provisioning-profiles/create-an-app-store-provisioning-profile/).

## 5. Protect the GitHub build

- [ ] Check [xlyk/sole → Settings → Actions → General](https://github.com/xlyk/sole/settings/actions) and confirm the repository, release branch and permission to edit workflow files. Check that Actions and [GitHub-hosted macOS runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) are allowed and review any billing limits. If you use another repository or branch, change all references below. Your native source and artwork must be present on the release branch.
- [ ] In [Settings → Environments](https://github.com/xlyk/sole/settings/environments), create **testflight**. Under **Deployment branches and tags**, select **Selected branches and tags** and allow only the branch `main`. Add yourself as a required reviewer. If you are the only reviewer and will trigger builds yourself, leave **Prevent self-review** off. Review changes to build scripts and workflows before approving release jobs. [GitHub environment protections](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments).
- [ ] Add these **environment variables** inside **testflight**. These exact names are proposed for SOLE's workflow.

| Variable | Value |
|---|---|
| `IOS_BUNDLE_ID` | Exact ID accepted in step 2 |
| `APPLE_TEAM_ID` | Developer membership Team ID |
| `ASC_KEY_ID` | Key ID of the team key in step 3 |
| `ASC_ISSUER_ID` | Issuer ID from the same Apple team |

- [ ] Add these four **environment secrets** inside **testflight**. Base64 is just a file encoding. Treat it as sensitive. [GitHub's Apple signing guide](https://docs.github.com/en/actions/how-tos/deploy/deploy-to-third-party-platforms/sign-xcode-applications).

| Secret | Contents |
|---|---|
| `ASC_PRIVATE_KEY` | Entire original multiline .p8 text including its BEGIN and END lines |
| `IOS_DISTRIBUTION_P12_BASE64` | Base64 of sole.p12 |
| `IOS_P12_PASSWORD` | .p12 export password |
| `IOS_PROFILE_BASE64` | Base64 of sole.mobileprovision |

### Optional way to set the four secrets

Use the [GitHub CLI](https://cli.github.com/manual/gh_secret_set) on your computer, signed in to the GitHub account that manages `xlyk/sole`. Run from the private folder after confirming the environment protection rules. Replace `AuthKey_EXAMPLE.p8` with the real filename. When prompted for `IOS_P12_PASSWORD`, type the export password. The last command lists names only.

```sh
gh secret set ASC_PRIVATE_KEY --repo xlyk/sole --env testflight < AuthKey_EXAMPLE.p8
openssl base64 -A -in sole.p12 | gh secret set IOS_DISTRIBUTION_P12_BASE64 --repo xlyk/sole --env testflight
gh secret set IOS_P12_PASSWORD --repo xlyk/sole --env testflight
openssl base64 -A -in sole.mobileprovision | gh secret set IOS_PROFILE_BASE64 --repo xlyk/sole --env testflight
gh secret list --repo xlyk/sole --env testflight
```

If you prefer GitHub's web form, use **Add environment secret** for each row. To make the two Base64 values, run these commands locally and copy the contents of each resulting private file to its respective secret. Never use a web-based file converter for signing material.

```sh
openssl base64 -A -in sole.p12 -out sole-p12.txt
openssl base64 -A -in sole.mobileprovision -out sole-profile.txt
```

### Build settings for the first release

Use a trusted macOS runner with [Xcode 26 and the iOS 26 SDK or later](https://developer.apple.com/support/upcoming-requirements/requirement-20260428a/). Verify Apple's latest requirements again before uploading. The SDK version used to build the app is independent of the minimum iOS 16 device target.

Use `native/project.godot` as the source and install matching Godot 4.7.2 export templates. Export and prepare a fresh project with `tools/ios_project.py` using the registered bundle ID. Its shared scheme is `SOLE`. An unsigned compile can run first. The protected release job can import the distribution identity into an ephemeral keychain, apply the matching profile, set the actual team and an unused build number, archive for generic iOS and export for App Store Connect. Use the team key for upload and remove the temporary keychain, key files and profile on exit. Only a trusted release job should receive credentials. Keep secrets out of pull request builds and artifacts.

The download includes Godot's privacy declarations and sets `ITSAppUsesNonExemptEncryption` to false as a starting assumption for offline gameplay. Review the final binaries and any added SDKs before confirming the answers. Verify privacy declarations and rights to all distributed content, including models, fonts and textures. There is no account login, analytics service or remote asset service in this build.

## 6. Test on your iPhone

- [ ] In **App Store Connect → Apps → SOLE → TestFlight → Internal Testing**, create **SOLE Internal**, select the processed build and add yourself using **Invite Testers**. If the option is unavailable before upload, return after the build finishes processing. [Apple's internal testing guide](https://developer.apple.com/help/app-store-connect/test-a-beta-version/add-internal-testers/).
- [ ] Install [TestFlight](https://apps.apple.com/app/testflight/id899247664) on the iPhone.
- [ ] Once the proposed workflow is configured and reviewed, trigger the first release manually on `main` and review the deployment. The proposed workflow uses a GitHub-hosted Mac with [Apple's required Xcode and SDK](https://developer.apple.com/support/upcoming-requirements/), assigns a unique build number, signs with a temporary keychain, and uploads to App Store Connect. It does not publish an App Store listing.
- [ ] Wait for Apple to process the build. Resolve any [export compliance questions](https://developer.apple.com/help/app-store-connect/test-a-beta-version/provide-export-compliance-information-for-beta-builds/) based on the final app. If necessary, add the build to the group manually. Accept the invitation and tap **Install**. TestFlight builds expire after 90 days.
- [ ] Try all three modes, a two-thumb catch, a rail, a miss and replay, Koi Tide selection and Tide Low colors. Verify audio, haptics, incoming interruption and resume, photo saving, safe area around the camera and home indicator, settings persistence and an airplane-mode relaunch. Record the model, iOS version and build number for any issue.
- [ ] For friends or the public, use an external group. Prepare a beta description, feedback email, review contact, testing notes and any required sign-in instructions. The first external build goes through TestFlight App Review. [Test information](https://developer.apple.com/help/app-store-connect/test-a-beta-version/provide-test-information/) and [external invitations](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers/).

## What to send back

Share the repository and release branch, the accepted app name and bundle ID, the chosen game version, whether the first test is internal, and which setup steps are complete. Confirm that the App Store record exists, the proposed GitHub names match and the environment has the four secrets. Share only their names. Mention any differences in environment or profile names. The iPhone model and iOS version help with testing. Keep credentials in GitHub and personal account information with Apple. No Apple login for the assistant is needed.
