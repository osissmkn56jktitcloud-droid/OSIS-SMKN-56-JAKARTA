import { NextResponse } from 'next/server';
import getMongoClient from '@/lib/mongodb';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

function getLocalData() {
    try {
        const filePath = path.join(process.cwd(), 'data', 'organisasi.json');
        if (fs.existsSync(filePath)) {
            const fileData = fs.readFileSync(filePath, 'utf8');
            return JSON.parse(fileData);
        }
    } catch (e) {
        console.error("Local read failed", e);
    }
    return [];
}

function saveLocalData(data) {
    try {
        const filePath = path.join(process.cwd(), 'data', 'organisasi.json');
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
        return true;
    } catch (e) {
        console.error("Local write failed", e);
        return false;
    }
}

export async function GET() {
    try {
        const client = await getMongoClient();
        const db = client.db('osis_db');
        const members = await db.collection('members').find({}).toArray();
        return NextResponse.json(members);
    } catch (error) {
        console.warn("MongoDB GET failed, falling back to local file:", error.message);
        const localMembers = getLocalData();
        return NextResponse.json(localMembers);
    }
}

export async function POST(request) {
    let data;
    try {
        data = await request.json();
    } catch (err) {
        return NextResponse.json({ success: false, message: 'Invalid JSON request' }, { status: 400 });
    }

    try {
        const client = await getMongoClient();
        const db = client.db('osis_db');

        const newEntry = {
            id: Date.now(),
            ...data
        };

        await db.collection('members').insertOne(newEntry);

        // Keep local copy in sync
        const localMembers = getLocalData();
        localMembers.push(newEntry);
        saveLocalData(localMembers);

        return NextResponse.json({ success: true, message: 'Data berhasil ditambahkan!' });
    } catch (error) {
        console.warn("MongoDB POST failed, saving to local file:", error.message);
        
        const newEntry = {
            id: Date.now(),
            ...data
        };
        const localMembers = getLocalData();
        localMembers.push(newEntry);
        const saved = saveLocalData(localMembers);
        
        if (saved) {
            return NextResponse.json({ success: true, message: 'Data berhasil ditambahkan!' });
        } else {
            return NextResponse.json({ success: false, message: 'Gagal menyimpan data secara lokal.' }, { status: 500 });
        }
    }
}

export async function DELETE(request) {
    try {
        const { searchParams } = new URL(request.url);
        const id = searchParams.get('id');

        if (!id) return NextResponse.json({ success: false, message: 'ID required' }, { status: 400 });

        try {
            const client = await getMongoClient();
            const db = client.db('osis_db');

            // Handle both string and number IDs potentially
            await db.collection('members').deleteOne({ id: Number(id) });

            // Sync local copy
            const localMembers = getLocalData();
            const updated = localMembers.filter(m => m.id.toString() !== id.toString());
            saveLocalData(updated);

            return NextResponse.json({ success: true, message: 'Data berhasil dihapus!' });
        } catch (error) {
            console.warn("MongoDB DELETE failed, deleting from local file:", error.message);
            
            const localMembers = getLocalData();
            const updated = localMembers.filter(m => m.id.toString() !== id.toString());
            const saved = saveLocalData(updated);
            
            if (saved) {
                return NextResponse.json({ success: true, message: 'Data berhasil dihapus!' });
            } else {
                return NextResponse.json({ success: false, message: 'Gagal menghapus data secara lokal.' }, { status: 500 });
            }
        }
    } catch (error) {
        return NextResponse.json({ success: false, message: 'Gagal menghapus data.' }, { status: 500 });
    }
}
