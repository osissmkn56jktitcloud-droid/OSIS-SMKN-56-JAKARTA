import { NextResponse } from 'next/server';
import getMongoClient from '@/lib/mongodb';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

// Default divisions if DB is empty
const DEFAULT_DIVISIONS = [
    "Inti",
    "Sekbid 1: Keagamaan dan Budi Pekerti Luhur",
    "Sekbid 2: Organisasi dan Olahraga",
    "Sekbid 3: Kewirausahaan",
    "Sekbid 4: Hubungan Masyarakat",
    "Sekbid 5: Bela Negara dan Kehidupan Berbangsa",
    "Sekbid 6: Sastra dan Bahasa",
    "Sekbid 7: Media Publikasi"
];

function getLocalDivisions() {
    try {
        const filePath = path.join(process.cwd(), 'data', 'divisions.json');
        if (fs.existsSync(filePath)) {
            const fileData = fs.readFileSync(filePath, 'utf8');
            return JSON.parse(fileData);
        }
    } catch (e) {
        console.error("Local read failed for divisions", e);
    }
    return DEFAULT_DIVISIONS;
}

function saveLocalDivisions(data) {
    try {
        const filePath = path.join(process.cwd(), 'data', 'divisions.json');
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
        return true;
    } catch (e) {
        console.error("Local write failed for divisions", e);
        return false;
    }
}

export async function GET() {
    try {
        const client = await getMongoClient();
        const db = client.db('osis_db');
        const result = await db.collection('settings').findOne({ type: 'divisions' });

        if (!result || !result.items) {
            return NextResponse.json(DEFAULT_DIVISIONS);
        }
        return NextResponse.json(result.items);
    } catch (error) {
        console.warn("MongoDB GET divisions failed, falling back to local file:", error.message);
        return NextResponse.json(getLocalDivisions());
    }
}

export async function POST(request) {
    let data;
    try {
        data = await request.json(); // Expects array of strings
    } catch (err) {
        return NextResponse.json({ success: false, message: 'Invalid JSON request' }, { status: 400 });
    }

    try {
        const client = await getMongoClient();
        const db = client.db('osis_db');

        // Upsert the divisions setting
        await db.collection('settings').updateOne(
            { type: 'divisions' },
            { $set: { type: 'divisions', items: data } },
            { upsert: true }
        );

        // Sync local
        saveLocalDivisions(data);

        return NextResponse.json({ success: true, message: 'Structure updated' });
    } catch (error) {
        console.warn("MongoDB POST divisions failed, saving to local file:", error.message);
        const saved = saveLocalDivisions(data);
        if (saved) {
            return NextResponse.json({ success: true, message: 'Structure updated' });
        } else {
            return NextResponse.json({ success: false, message: 'Failed to update locally' }, { status: 500 });
        }
    }
}
