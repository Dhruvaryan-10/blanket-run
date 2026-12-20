# Demo video script (2:45)

## Before you record

- Use the deployed site, not localhost.
- Post one donation first to warm up the Lambda.
- Bedrock is still blocked on this AWS account, so the result page will say the backup matcher handled the donation. The script below says this openly. Don't say on camera that the AI read the message.
- Open the landing page, the volunteer board and the README diagram in separate tabs.
- Deliver one donation beforehand so the counters don't start at zero.

## Script

| Time | On screen | Say |
| --- | --- | --- |
| 0:00–0:25 | Landing page | "Between 2019 and 2023, cold exposure killed more than three and a half thousand people in India. Most of us have a spare blanket at home. What we don't have is an easy way to get it to someone who needs it tonight. That's why I built Blanket Run." |
| 0:25–0:35 | Scroll past the counters, click **Donate** | "These counters are live. Let's add to them." |
| 0:35–1:05 | Paste message 1, click **Find a shelter** | "There's no form to fill. I just write what I have, the way I'd text a friend. The app reads the message and looks up shelters in DynamoDB." |
| 1:05–1:25 | Point to the result card | "It found the items, the place and when I'm free. It picked a shelter, and it tells me why. This one was handled by our backup matcher, and the page says so. I'll explain why in a moment." |
| 1:25–1:40 | **Donate something else**, paste message 2 | "People don't always write in English, so it reads Hinglish too. Kambal becomes blankets, and kal subah becomes tomorrow morning." |
| 1:40–2:00 | Volunteer board: **Accept pickup**, **On the way**, **Mark delivered** | "Now I'm a volunteer. I accept the pickup, and nobody else can claim it. I drop it off, and mark it delivered." |
| 2:00–2:08 | Landing page counters | "And the count goes up." |
| 2:08–2:32 | README architecture diagram | "It runs on AWS. Amplify hosts the site. API Gateway and Lambda run the backend. DynamoDB holds the data. We built a Strands agent on Amazon Bedrock to read messages and choose the shelter. AWS hasn't enabled Bedrock on our new account yet, so today you saw the fallback we built for exactly that. No donation gets lost." |
| 2:32–2:45 | Landing page | "Next come real shelter data and WhatsApp. The blankets are already in our cupboards. Blanket Run gets them where they're needed." |

## Sample donor messages

1. `I have 10 blankets and 5 jackets in Sector 62 Noida, free after 6pm today`
   Expect 10 blankets and 5 jackets, matched to Saanjh Winter Shelter in Sector 62.
2. `Mere paas 15 kambal hain, Charbagh Lucknow mein, kal subah le jaiye`
   Expect 15 blankets, tomorrow morning, matched to Nawabi Rain Basera in Charbagh.
3. `20 food packets and 8 shawls near Lajpat Nagar, Delhi. Pick up before 9pm tonight`
   Expect 20 food packets and 8 shawls, matched to Aasra Rain Basera in Nizamuddin.

All three are also one-click examples on the Donate page.
