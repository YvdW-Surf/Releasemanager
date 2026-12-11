<!--
  Default deployment steps for application releases, from the Confluence template
  "Template nieuwe app-release" (open question Q23). Replace <tag> and <component>.
  Copied into every new application release; later changes here do not alter existing
  releases. The API reads this file at startup: restart it after editing.
-->

## Before the release

- [ ] Add the release to the SURF CAB calendar
- [ ] Send the release announcement
- [ ] Application changes: announce the release on #surfconext in Slack and keep the channel informed of the status
- [ ] Announce the release on #surfconext-tpm in Slack (highlight @channel)

Questions to answer in the release: dependencies on other apps? Database changes?
The full manual is the Confluence page "Release maken en deployen".

## Deployment

1. Go to the surfconext-deploy-environments folder and check out the tag:

   ```sh
   cd ~/surfconext-deploy-environments
   ./scripts/repo-update <tag>
   ```

2. **TEST2**

   ```sh
   ./scripts/appdeploy test2 <component>
   ```

3. **ACC**, for each component:
   1. Check for unexpected changes:

      ```sh
      ./scripts/appdeploy accblauw <component> --check
      ```

   2. Load balancer 100% to red:

      ```sh
      ./scripts/blauw acc <component> 0
      ```

   3. Deploy to blue:

      ```sh
      ./scripts/appdeploy accblauw <component>
      ```

   4. Load balancer 100% to blue:

      ```sh
      ./scripts/blauw acc <component> 100
      ```

   5. Deploy to red:

      ```sh
      ./scripts/appdeploy accrood <component>
      ```

   6. Load balancer 50/50, blue and red:

      ```sh
      ./scripts/blauw acc <component> 50
      ```

4. **TEST**: check for unexpected changes, then deploy:

   ```sh
   ./scripts/appdeploy test <component> --check
   ./scripts/appdeploy test <component>
   ```

5. **Set the tag**, then **PROD 4E SET**: check for unexpected changes, then deploy:

   ```sh
   ./scripts/appdeploy 4eset <component> --check
   ./scripts/appdeploy 4eset <component>
   ```

6. **PROD load balancer 100% red, 0% blue**

   ```sh
   ./scripts/blauw prod <component> 0
   ```

7. **Check** for unexpected changes:

   ```sh
   ./scripts/appdeploy prodblauw <component> --check
   ```

8. **PRODBLAUW**

   ```sh
   ./scripts/appdeploy prodblauw <component>
   ```

9. **PROD load balancer 0% red, 100% blue**

   ```sh
   ./scripts/blauw prod <component> 100
   ```

10. **PRODROOD**

    ```sh
    ./scripts/appdeploy prodrood <component>
    ```

11. **PROD load balancer 50/50**

    ```sh
    ./scripts/blauw prod <component> 50
    ```

## After the release

- [ ] Merged with main
