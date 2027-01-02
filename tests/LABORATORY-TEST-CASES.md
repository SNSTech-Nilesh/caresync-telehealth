# Laboratory test cases

Run with `npx playwright test api/laboratory.spec.ts screens/laboratory.spec.ts` from the `tests` folder.
Build the site first (see the note at the end).
Total: 51 test cases.


## API tests (`tests/api/laboratory.spec.ts`)

| # | Area | Test case |
|---|---|---|
| 1 | doctors set up laboratories | a doctor adds a laboratory with its tests and the mobile number it signs in with |
| 2 | doctors set up laboratories | adding a laboratory checks the name, the mobile number and that a test is given |
| 3 | doctors set up laboratories | a number that already belongs to a doctor or staff member cannot become a laboratory |
| 4 | doctors set up laboratories | a patient with visits cannot be turned into a laboratory, and a patient with none can, then goes back when removed |
| 5 | doctors set up laboratories | a laboratory can be renamed and its test list is replaced as a whole |
| 6 | doctors set up laboratories | a laboratory that has been sent tests cannot be removed |
| 7 | doctors set up laboratories | an unknown laboratory is reported as not found |
| 8 | doctors set up laboratories | only the doctor manages laboratories |
| 9 | a laboratory keeps its price list and details | a test is added with its price in rupees and the hours it takes |
| 10 | a laboratory keeps its price list and details | a test cannot be added twice, and blank price and hours mean none |
| 11 | a laboratory keeps its price list and details | prices and hours are checked before they are saved |
| 12 | a laboratory keeps its price list and details | a lab can change its own test’s price and hours, but not another lab’s |
| 13 | a laboratory keeps its price list and details | a test can be taken off the list, and the list shows only this lab’s tests |
| 14 | a laboratory keeps its price list and details | a lab profile can be read and saved, and an empty name is refused |
| 15 | a laboratory keeps its price list and details | a staff account that is not linked to a laboratory is refused with a clear message |
| 16 | a laboratory keeps its price list and details | patients and reception cannot use the laboratory’s own pages |
| 17 | reception sends tests to laboratories | reception sees each test with the labs that do it, and their prices and hours |
| 18 | reception sends tests to laboratories | tests cannot be sent before the doctor issues the prescription |
| 19 | reception sends tests to laboratories | a test is sent with the doctor’s details and the lab’s price and promised time |
| 20 | reception sends tests to laboratories | a test cannot go to a lab that does not do it, or that is not on the prescription |
| 21 | reception sends tests to laboratories | sending a test again to another lab moves it, and its stage starts over |
| 22 | reception sends tests to laboratories | a later price change does not change a test that was already sent |
| 23 | reception sends tests to laboratories | a test that has been reported cannot be sent again |
| 24 | reception sends tests to laboratories | reception sees the lab options only, and laboratories cannot read reception’s list |
| 25 | a laboratory works its tests | a lab sees only its own tests, with the patient but without phone numbers |
| 26 | a laboratory works its tests | a test moves to sample taken and then in the lab, in order, and cannot skip a stage |
| 27 | a laboratory works its tests | a lab note is trimmed and saved, and another lab cannot change it |
| 28 | a laboratory works its tests | the list filters by stage and by patient or test name, and rejects bad input |
| 29 | a laboratory works its tests | the billing range finds tests sent in it, and the default list hides reports older than two weeks |
| 30 | lab reports | a PDF report uploads, and the lab gets back the same file |
| 31 | lab reports | a PNG report is accepted, and the file type comes from its contents, not its name |
| 32 | lab reports | reports that are too large, missing, or sent to another lab’s test are refused |
| 33 | lab reports | uploading again replaces the earlier report |
| 34 | lab reports | the report goes to reception and the patient’s own website; nobody else can read it |
| 35 | lab reports | a patient sees their own reports on the bookings page and no one else’s |
| 36 | medical certificates | reception makes a certificate for a visit the patient attended, and it is numbered and downloadable |
| 37 | medical certificates | a certificate is refused for a visit that has not been attended, and for bad input |
| 38 | medical certificates | the visit’s doctor can download the certificate; another doctor and the patient cannot |
| 39 | medical certificates | certificates get a new number each time |

## Browser tests (`tests/screens/laboratory.spec.ts`)

| # | Area | Test case |
|---|---|---|
| 1 | laboratory portal | a laboratory signs in with its mobile code and lands on its work board |
| 2 | laboratory portal | a test walks through sample taken, in the lab and reported, with a note, and the report downloads |
| 3 | laboratory portal | the tabs and the search narrow the work board |
| 4 | laboratory portal | a test past its promised time is marked overdue |
| 5 | laboratory portal | the price list adds a test with its price and hours, and a price can be changed on the row |
| 6 | laboratory portal | the patients page lists the patient with the tests done for them |
| 7 | laboratory portal | billing adds up the tests sent in the range and the CSV downloads |
| 8 | laboratory portal | the laboratory’s details save, and show the sign-in mobile |
| 9 | reception and the patient with lab tests | reception sends a test to a lab from the visit, and the lab shows the doctor’s details |
| 10 | reception and the patient with lab tests | reception hands the report over from the lab dialog, once the lab has uploaded it |
| 11 | reception and the patient with lab tests | the patient downloads the report from bookings, and another patient does not see it |
| 12 | reception and the patient with lab tests | reception makes a medical certificate from the visit and it downloads |


## Note on building the test site

`node setup/build.mjs` uses Turbopack, which stalled in its compile step on the machine these tests were run on. Use the webpack build instead, which uses the same test environment:

```bash
cd tests
node setup/build-webpack.mjs
```

Build again every time the app code changes, because the Firebase project ID and other public settings are written into the build.
