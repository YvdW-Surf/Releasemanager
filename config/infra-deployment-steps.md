<!--
  Default deployment steps for infrastructure releases, from the Confluence infra release
  template (open question Q23). Replace <BRANCH>, <TAG>, <APP> and <4E-SET-HOST>.
  Copied into every new infrastructure release; later changes here do not alter existing
  releases. The API reads this file at startup: restart it after editing.
-->

## Release details

- Tag openconext-deploy:
- Tag surfconext-deploy-environments:
- Branch openconext-deploy:
- Branch surfconext-deploy-environments:
- Dependencies?
- Where / who tests?

The full manual is the Confluence page "Release maken en deployen".

## Preparation

- [ ] Create a release or feature branch
- [ ] **TEST2** from the branch (from the deploy host)
- [ ] If needed, run `--check` on all machines in all environments:

  ```sh
  cd ~/surfconext-deploy-environments
  ./scripts/repo-update <BRANCH>
  ./scripts/infradeploy test2 <APP> --check
  ./scripts/infradeploy acc <APP> --check
  ./scripts/infradeploy test <APP> --check
  ./scripts/infradeploy prd <APP> --check
  ```

- [ ] Tag your branch
- [ ] Create your PR

## Deployment

- [ ] **ACC** from the tag:

  ```sh
  cd ~/surfconext-deploy-environments
  ./scripts/repo-update <TAG>
  ./scripts/infradeploy acc <APP> --check
  ./scripts/infradeploy acc <APP>
  ```

- [ ] Set the production date of the release in the calendar
- [ ] Announcement: ask for it in the #surfconext Slack channel
- [ ] Warn Prolo, especially outside office hours
- [ ] Also warn your TPM colleagues if it is a MGNT change
- [ ] **TEST** from your tag:

  ```sh
  cd ~/surfconext-deploy-environments
  ./scripts/repo-update <TAG>
  ./scripts/infradeploy test <APP> --check
  ./scripts/infradeploy test <APP>
  ```

- [ ] Merged with main
- [ ] **MGNT**
- [ ] **PROD 4E SET**:

  ```sh
  cd ~/surfconext-deploy-environments
  ./scripts/repo-update <TAG>
  ./scripts/infradeploy prod <APP> --check -l <4E-SET-HOST>
  ./scripts/infradeploy prod <APP> -l <4E-SET-HOST>
  ```

- [ ] **PROD UT**:

  ```sh
  cd ~/surfconext-deploy-environments
  ./scripts/repo-update <TAG>
  ./scripts/infradeploy prod <APP> --check -l utrecht
  ./scripts/infradeploy prod <APP> -l utrecht
  ```

- [ ] **PROD AMS**:

  ```sh
  cd ~/surfconext-deploy-environments
  ./scripts/repo-update <TAG>
  ./scripts/infradeploy prod <APP> --check -l amsterdam
  ./scripts/infradeploy prod <APP> -l amsterdam
  ```

- [ ] **PROD TIL**:

  ```sh
  cd ~/surfconext-deploy-environments
  ./scripts/repo-update <TAG>
  ./scripts/infradeploy prod <APP> --check -l tilburg
  ./scripts/infradeploy prod <APP> -l tilburg
  ```

## After the release

- [ ] Update the documentation if needed
- [ ] Update the TPM board

## Testing

For example, for the load balancer: the curl commands on the Confluence page
"Loadbalancer beheer", and the ELK dashboard.

## Change commands / procedure

## Bijzonderheden (notes)
